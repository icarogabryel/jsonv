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

export class VariableResolver {
  // variable name -> value already compiled to JSON
  private readonly variables = new Map<string, string>();

  declare(name: string, value: string): void {
    if (this.variables.has(name)) {
      throw new JsonvReferenceError(`Variable ${name} is already declared`);
    }

    this.variables.set(name, value);
  }

  resolve(name: string): string {
    const value = this.variables.get(name);

    if (value === undefined) {
      throw new JsonvReferenceError(`Variable ${name} is not declared`);
    }

    return value;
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
  private readonly resolver = new VariableResolver();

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
    const result = this.parseDocument();

    if (this.current.type !== "EOF") {
      throw new JsoncSyntaxError(
        `Unexpected trailing token ${this.current.type} (` +
          `${JSON.stringify(this.current.value)})`,
      );
    }

    return result;
  }

  // Grammar rules

  // document = value
  private parseDocument(): string {
    return this.parseValue();
  }

  // value = object | array | STRING | NUMBER | VARIABLE
  //       | "true" | "false" | "null"
  private parseValue(): string {
    switch (this.current.type) {
      case "LBRACE":
        return this.parseObject();
      case "LBRACKET":
        return this.parseArray();
      case "VARIABLE":
        return this.resolver.resolve(this.advance().value);
      case "STRING":
      case "NUMBER":
      case "TRUE":
      case "FALSE":
      case "NULL":
        return this.advance().value;
      default:
        throw new JsoncSyntaxError(
          `Unexpected token ${this.current.type} (` +
            `${JSON.stringify(this.current.value)})`,
        );
    }
  }

  // object = "{", [ member, { ",", member }, [ "," ] ], "}"
  private parseObject(): string {
    this.expect("LBRACE");
    const members: string[] = [];

    while (this.current.type !== "RBRACE") {
      const member = this.parseMember();
      if (member !== null) members.push(member);
      this.expectCommaOrClosing("RBRACE");
    }

    this.expect("RBRACE");
    return "{" + members.join(",") + "}";
  }

  // member = (STRING | VARIABLE), ":", value
  // Returns null for declarations: they are not part of the output.
  private parseMember(): string | null {
    if (this.current.type === "VARIABLE") {
      const name = this.advance().value;
      this.expect("COLON");
      // Declared only after parsing the value, so "$a: $a" is rejected
      this.resolver.declare(name, this.parseValue());
      return null;
    }

    const key = this.expect("STRING").value;
    this.expect("COLON");
    return `${key}:${this.parseValue()}`;
  }

  // array = "[", [ value, { ",", value }, [ "," ] ], "]"
  private parseArray(): string {
    this.expect("LBRACKET");
    const items: string[] = [];

    while (this.current.type !== "RBRACKET") {
      items.push(this.parseValue());
      this.expectCommaOrClosing("RBRACKET");
    }

    this.expect("RBRACKET");
    return "[" + items.join(",") + "]";
  }
}
