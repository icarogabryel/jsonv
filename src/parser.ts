type TokenType =
  | "LBRACE"
  | "RBRACE"
  | "LBRACKET"
  | "RBRACKET"
  | "COLON"
  | "COMMA"
  | "STRING"
  | "NUMBER"
  | "VARIABLE"
  | "TRUE"
  | "FALSE"
  | "NULL"
  | "EOF";

interface Token {
  type: TokenType;
  value: string;
}

export class JsoncSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JsoncSyntaxError";
  }
}

export class JsonvReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JsonvReferenceError";
  }
}

type Compile = () => string;

class Variable {
  private value: string | undefined = undefined;
  private resolving = false;
  used = false;

  constructor(
    readonly name: string,
    readonly position: number,
    private readonly compile: Compile,
  ) {}

  evaluate(): string {
    if (this.value !== undefined) return this.value;

    if (this.resolving) {
      throw new JsonvReferenceError(
        `Circular reference in variable ${this.name}`,
      );
    }

    this.resolving = true;
    this.value = this.compile();
    this.resolving = false;

    return this.value;
  }
}

export class VariableResolver {
  private readonly variables = new Map<string, Variable>();

  constructor(private readonly parent?: VariableResolver) {}

  declare(name: string, position: number, compile: Compile): Variable {
    if (this.variables.has(name)) {
      throw new JsonvReferenceError(`Variable ${name} is already declared`);
    }

    const variable = new Variable(name, position, compile);
    this.variables.set(name, variable);
    return variable;
  }

  resolve(name: string): string {
    const variable = this.lookup(name);

    if (variable === undefined) {
      throw new JsonvReferenceError(`Variable ${name} is not declared`);
    }

    variable.used = true;
    return variable.evaluate();
  }

  private lookup(name: string): Variable | undefined {
    return this.variables.get(name) ?? this.parent?.lookup(name);
  }
}

const TOKEN_PATTERNS: { type: TokenType; pattern: RegExp }[] = [
  {
    type: "STRING",
    pattern:
      /^"(?:[\u0020\u0021\u0023-\u005B\u005D-\uFFFF]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/,
  },
  { type: "NUMBER", pattern: /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/ },
  { type: "VARIABLE", pattern: /^\$[a-zA-Z_][a-zA-Z0-9_-]*/ },
  { type: "LBRACE", pattern: /^\{/ },
  { type: "RBRACE", pattern: /^\}/ },
  { type: "LBRACKET", pattern: /^\[/ },
  { type: "RBRACKET", pattern: /^\]/ },
  { type: "COLON", pattern: /^:/ },
  { type: "COMMA", pattern: /^,/ },
  { type: "TRUE", pattern: /^true/ },
  { type: "FALSE", pattern: /^false/ },
  { type: "NULL", pattern: /^null/ },
];

const SKIP_PATTERNS: RegExp[] = [/^\s+/, /^\/\/[^\n]*/, /^\/\*[\s\S]*?\*\//];

export class Parser {
  private position = 0;
  private current: Token;
  private readonly declarations: Variable[] = [];
  readonly warnings: string[] = [];

  constructor(private readonly source: string) {
    this.current = this.nextToken();
  }

  private nextToken(): Token {
    while (this.position < this.source.length) {
      const rest = this.source.slice(this.position);

      // Skip whitespace and comments
      const skip = SKIP_PATTERNS.find((re) => re.test(rest));
      if (skip) {
        this.position += rest.match(skip)![0].length;
        continue;
      }

      // Match tokens
      for (const { type, pattern } of TOKEN_PATTERNS) {
        const match = rest.match(pattern);
        if (match) {
          this.position += match[0].length;
          return { type, value: match[0] };
        }
      }

      // If no token matched, throw an error
      throw new JsoncSyntaxError(
        `Unexpected character '${this.source[this.position]}' at position ` +
          `${this.position}`,
      );
    }

    return { type: "EOF", value: "" };
  }

  private advance(): Token {
    const lastCurrent = this.current;
    this.current = this.nextToken();
    return lastCurrent;
  }

  private expect(type: TokenType): Token {
    if (this.current.type !== type) {
      throw new JsoncSyntaxError(
        `Expected ${type}, got ${this.current.type} (` +
          `${JSON.stringify(this.current.value)})`,
      );
    }

    return this.advance();
  }

  private expectCommaOrClosing(closingType: "RBRACE" | "RBRACKET"): void {
    if (this.current.type === "COMMA") {
      this.advance();
      return;
    }

    if (this.current.type !== closingType) {
      throw new JsoncSyntaxError(
        `Expected COMMA or ${closingType}, got ${this.current.type} (` +
          `${JSON.stringify(this.current.value)})`,
      );
    }
  }

  parse(): string {
    // 1st pass: syntax and declarations
    const compile = this.parseDocument();

    if (this.current.type !== "EOF") {
      throw new JsoncSyntaxError(
        `Unexpected trailing token ${this.current.type} (` +
          `${JSON.stringify(this.current.value)})`,
      );
    }

    const result = compile();

    const unused = this.declarations
      .filter((variable) => !variable.used)
      .sort((a, b) => a.position - b.position);

    for (const { name, position } of unused) {
      this.warnings.push(
        `Variable ${name} is declared but never used (position ${position})`,
      );
    }

    for (const variable of unused) variable.evaluate();

    return result;
  }

  // Grammar rules

  // document = value
  private parseDocument(): Compile {
    return this.parseValue(new VariableResolver());
  }

  // value = object | array | STRING | NUMBER | VARIABLE | "true" | "false" | "null"
  private parseValue(scope: VariableResolver): Compile {
    switch (this.current.type) {
      case "LBRACE":
        return this.parseObject(scope);
      case "LBRACKET":
        return this.parseArray(scope);
      case "VARIABLE": {
        const name = this.advance().value;
        return () => scope.resolve(name);
      }
      case "STRING":
      case "NUMBER":
      case "TRUE":
      case "FALSE":
      case "NULL": {
        const literal = this.advance().value;
        return () => literal;
      }
      default:
        throw new JsoncSyntaxError(
          `Unexpected token ${this.current.type} (` +
            `${JSON.stringify(this.current.value)})`,
        );
    }
  }

  // object = "{", [ member, { ",", member }, [ "," ] ], "}"
  private parseObject(parent: VariableResolver): Compile {
    this.expect("LBRACE");
    const scope = new VariableResolver(parent);
    const members: Compile[] = [];

    while (this.current.type !== "RBRACE") {
      const member = this.parseMember(scope);
      if (member !== null) members.push(member);
      this.expectCommaOrClosing("RBRACE");
    }

    this.expect("RBRACE");
    return () => "{" + members.map((member) => member()).join(",") + "}";
  }

  // member = (STRING | VARIABLE), ":", value
  private parseMember(scope: VariableResolver): Compile | null {
    if (this.current.type === "VARIABLE") {
      const position = this.position - this.current.value.length;
      const name = this.advance().value;
      this.expect("COLON");
      const value = this.parseValue(scope);
      this.declarations.push(scope.declare(name, position, value));
      return null;
    }

    const key = this.expect("STRING").value;
    this.expect("COLON");
    const value = this.parseValue(scope);
    return () => `${key}:${value()}`;
  }

  // array = "[", [ value, { ",", value }, [ "," ] ], "]"
  private parseArray(scope: VariableResolver): Compile {
    this.expect("LBRACKET");
    const items: Compile[] = [];

    while (this.current.type !== "RBRACKET") {
      items.push(this.parseValue(scope));
      this.expectCommaOrClosing("RBRACKET");
    }

    this.expect("RBRACKET");
    return () => "[" + items.map((item) => item()).join(",") + "]";
  }
}
