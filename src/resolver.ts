export type Compile = () => string;

export class JsonvReferenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JsonvReferenceError";
  }
}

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
  private readonly declarations: Variable[];

  constructor(private readonly parent?: VariableResolver) {
    this.declarations = parent?.declarations ?? [];
  }

  declare(name: string, position: number, compile: Compile): void {
    if (this.variables.has(name)) {
      throw new JsonvReferenceError(`Variable ${name} is already declared`);
    }

    const variable = new Variable(name, position, compile);
    this.variables.set(name, variable);
    this.declarations.push(variable);
  }

  resolve(name: string): string {
    const variable = this.lookup(name);

    if (variable === undefined) {
      throw new JsonvReferenceError(`Variable ${name} is not declared`);
    }

    variable.used = true;
    return variable.evaluate();
  }

  getUnusedVariables(): { name: string; position: number }[] {
    return this.declarations
      .filter((variable) => !variable.used)
      .sort((a, b) => a.position - b.position)
      .map(({ name, position }) => ({ name, position }));
  }

  evaluateUnusedVariables(): void {
    const unused = this.declarations
      .filter((variable) => !variable.used)
      .sort((a, b) => a.position - b.position);
    for (const variable of unused) variable.evaluate();
  }

  private lookup(name: string): Variable | undefined {
    return this.variables.get(name) ?? this.parent?.lookup(name);
  }
}
