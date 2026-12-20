# JSONV

JSONV (JSON with Variables) is a JSONC (JSON with Comments) superset that
extends it with variable declarations, references, and object scoping.

It aims to provide a simple way to define reusable values in structured
configuration files while preserving the familiar syntax of JSON and JSONC.

## Features

- Fully compatible with JSONC with trailing comma syntax;
- Variable declarations using the `$` prefix;
- Scoping based on object nesting. Variable inheritance from parent scopes;
- Local variable overrides;
- Two-pass variable resolution, allowing declarations to appear after their
  references;
- Circular reference detection and error reporting;
- Compact JSON output with comments and variable declarations removed.

## Syntax

JSONV preserves JSONC syntax and introduces variable declarations and
references. If in key, is a declaration. If in value, is a reference. Variables
are declared using `$` followed by an identifier and a colon.

```plaintext
{
  $primary-color: "#555",
  theme: {
    color: $primary-color
  }
}
```

Variables can hold any valid JSON value, including strings, numbers, booleans,
null, arrays, and objects. Variables can also reference other variables.

### Scoping

JSONV uses scoping based on object nesting. A variable declared in an object is
available within that object and all its descendants.

```jsonv
{
  $color: "#555",

  header: {
    color: $color
  },

  footer: {
    color: $color
  }
}
```

Child objects inherit variables from their parent scopes. A variable declared in
a child scope overrides a variable with the same name in an ancestor scope.

```jsonv
{
  $color: "#555",

  header: {
    color: $color
  },

  footer: {
    $color: "#999",
    color: $color // This will resolve to "#999"
  }
}
```

The `header` inherits `#555`, while the `footer` uses its local value `#999`.
Local declarations do not modify their parent scopes or sibling scopes.

## Output

JSONV documents are resolved into compact, single-line JSON. Whitespace and
comments are removed, variable references are replaced by their corresponding
values, and variable declarations are omitted. Separators are generated only
between output members and array items, so removing declarations or handling a
trailing comma never leaves an invalid comma in the result.

## Usage

JSONV is designed to be available both as a JavaScript/TypeScript library and as
a command-line tool.

### Command Line

The CLI will support resolving JSONV files into standard JSONC and JSON.

```bash
jsonv input.jsonv --output output.json
```

### Package API

The package will also expose a programmatic API.

```typescript
import { parse, parseFile } from "jsonv";

const output = parse(`
{
  $color: "#555",
  button: {
    background: $color
  }
}
`);

const fileOutput = await parseFile("./config.jsonv");
```

## License

This project uses separate licenses for its software implementation and language
documentation.

- **Compiler:** Licensed under the [MIT License](LICENSE-MIT).
- **Language Specification and Documentation:** Licensed under
  [Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE-CC-BY-4.0).

The compiler and its source code may be used, modified, and distributed under
the terms of the MIT License.

The language specification and documentation may be shared and adapted under the
terms of CC BY 4.0, provided appropriate attribution is given to the original
author.
