/// <reference types="node" />

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parse,
  parseFile,
  JsoncSyntaxError,
  JsonvReferenceError,
} from "../src/index.js";
import { Parser } from "../src/parser.js";

describe("parse — primitives", () => {
  it.each([
    ['"hello"', '"hello"'],
    ['""', '""'],
    ['"with \\"escape\\""', '"with \\"escape\\""'],
    ['"café"', '"café"'],
    ["42", "42"],
    ["-42", "-42"],
    ["0", "0"],
    ["3.14", "3.14"],
    ["-3.14", "-3.14"],
    ["1e10", "1e10"],
    ["1e+10", "1e+10"],
    ["1e-10", "1e-10"],
    ["1.5e-3", "1.5e-3"],
    ["true", "true"],
    ["false", "false"],
    ["null", "null"],
  ])("parses %s as %s", (input, expected) => {
    expect(parse(input)).toBe(expected);
  });
});

describe("parse — objects", () => {
  it("empty", () => {
    expect(parse("{}")).toBe("{}");
  });
  it("single member", () => {
    expect(parse('{"a":1}')).toBe('{"a":1}');
  });
  it("multiple members", () => {
    expect(parse('{"a":1,"b":2}')).toBe('{"a":1,"b":2}');
  });
  it("nested object", () => {
    expect(parse('{"a":{"b":1}}')).toBe('{"a":{"b":1}}');
  });
  it("removes whitespace between tokens", () => {
    expect(parse('{ "a" : 1 , "b" : 2 }')).toBe('{"a":1,"b":2}');
  });
});

describe("parse — arrays", () => {
  it("empty", () => {
    expect(parse("[]")).toBe("[]");
  });
  it("single", () => {
    expect(parse("[1]")).toBe("[1]");
  });
  it("multiple", () => {
    expect(parse("[1,2,3]")).toBe("[1,2,3]");
  });
  it("mixed types", () => {
    expect(parse('[1,"two",true,null]')).toBe('[1,"two",true,null]');
  });
  it("nested", () => {
    expect(parse("[[1,2],[3,4]]")).toBe("[[1,2],[3,4]]");
  });
});

describe("parse — trailing commas", () => {
  it("object single", () => {
    expect(parse('{"a":1,}')).toBe('{"a":1}');
  });
  it("object multiple", () => {
    expect(parse('{"a":1,"b":2,}')).toBe('{"a":1,"b":2}');
  });
  it("nested objects", () => {
    expect(parse('{"a":{"b":1,},}')).toBe('{"a":{"b":1}}');
  });
  it("array single", () => {
    expect(parse("[1,]")).toBe("[1]");
  });
  it("array multiple", () => {
    expect(parse("[1,2,]")).toBe("[1,2]");
  });
  it("nested arrays", () => {
    expect(parse("[[1,],[2,],]")).toBe("[[1],[2]]");
  });
  it("empty object with no comma is valid", () => {
    expect(parse("{}")).toBe("{}");
  });
});

describe("parse — comments", () => {
  it("line comment before value", () => {
    expect(parse('// c\n{"a":1}')).toBe('{"a":1}');
  });
  it("line comment inside object", () => {
    expect(parse('{"a":1 // c\n}')).toBe('{"a":1}');
  });
  it("line comment with no trailing newline", () => {
    expect(parse('{"a":1} // c')).toBe('{"a":1}');
  });
  it("block comment before value", () => {
    expect(parse('/* c */{"a":1}')).toBe('{"a":1}');
  });
  it("block comment inside object", () => {
    expect(parse('{"a":/* c */1}')).toBe('{"a":1}');
  });
  it("multiline block comment", () => {
    expect(parse('/*\n line1\n line2\n*/{"a":1}')).toBe('{"a":1}');
  });
  it("multiple comments interleaved", () => {
    expect(parse('{ /* a */ "x" /* b */ : /* c */ 1 /* d */ , /* e */ }')).toBe(
      '{"x":1}',
    );
  });
});

describe("parse — whitespace", () => {
  it("handles newlines and tabs", () => {
    expect(parse('\n\t{"a"\n:\t1}\n')).toBe('{"a":1}');
  });
  it("handles CRLF", () => {
    expect(parse('{\r\n"a":1\r\n}')).toBe('{"a":1}');
  });
});

describe("parse — errors", () => {
  it("empty input", () => {
    expect(() => parse("")).toThrow(JsoncSyntaxError);
  });

  it("unexpected character (no token)", () => {
    expect(() => parse("@")).toThrow(/Unexpected character '@'/);
  });

  it("plus sign is not a number", () => {
    expect(() => parse("+1")).toThrow(JsoncSyntaxError);
  });

  it("unclosed object", () => {
    expect(() => parse("{")).toThrow(JsoncSyntaxError);
  });

  it("unclosed array", () => {
    expect(() => parse("[")).toThrow(JsoncSyntaxError);
  });

  it("unterminated string", () => {
    expect(() => parse('"unterminated')).toThrow(JsoncSyntaxError);
  });

  it("unclosed block comment", () => {
    expect(() => parse('/* unclosed{"a":1}')).toThrow(JsoncSyntaxError);
  });

  it("trailing token after document", () => {
    expect(() => parse("{} {}")).toThrowError(
      'Unexpected trailing token LBRACE ("{")',
    );
  });

  it("trailing comma after root value", () => {
    expect(() => parse("true,")).toThrowError(
      'Unexpected trailing token COMMA (",")',
    );
  });

  it("trailing double comma in object", () => {
    expect(() => parse('{"a":1,,}')).toThrow(JsoncSyntaxError);
  });

  it("trailing double comma in array", () => {
    expect(() => parse("[1,,2]")).toThrow(JsoncSyntaxError);
  });

  it("leading comma in object", () => {
    expect(() => parse("{,}")).toThrow(JsoncSyntaxError);
  });

  it("leading comma in array", () => {
    expect(() => parse("[,]")).toThrow(JsoncSyntaxError);
  });

  it("missing colon", () => {
    expect(() => parse('{"a" 1}')).toThrow(/Expected COLON/);
  });

  it("missing comma between array items", () => {
    expect(() => parse("[1 2]")).toThrowError(
      'Expected COMMA or RBRACKET, got NUMBER ("2")',
    );
  });

  it("missing comma between object members", () => {
    expect(() => parse('{"a":1 "b":2}')).toThrow(
      /Expected COMMA or RBRACE, got STRING/,
    );
  });

  it("missing value after colon", () => {
    expect(() => parse('{"a":}')).toThrow(JsoncSyntaxError);
  });

  it("non-string key (bareword)", () => {
    expect(() => parse("{a:1}")).toThrow(JsoncSyntaxError);
  });

  it("number key", () => {
    expect(() => parse("{1:2}")).toThrow(/Expected STRING/);
  });

  it("unquoted boolean value at root", () => {
    expect(() => parse("true false")).toThrow(/Unexpected trailing token/);
  });
});

describe("parse — realistic document", () => {
  it("produces valid JSON equal to the parsed structure", () => {
    const input = `
      // app config
      {
        "name": "my-app", /* comment on key */
        "version": "1.0.0",
        "keywords": [
          "alpha",
          "beta", // trailing comma in array
        ],
        "nested": {
          "enabled": true,
          "threshold": 3.14e-2,
          "list": [1, 2, 3,],
        },
      }
    `;

    const result = parse(input);

    // Output is a valid JSON string (no comments, no trailing commas).
    expect(() => JSON.parse(result)).not.toThrow();
    expect(JSON.parse(result)).toEqual({
      name: "my-app",
      version: "1.0.0",
      keywords: ["alpha", "beta"],
      nested: {
        enabled: true,
        threshold: 3.14e-2,
        list: [1, 2, 3],
      },
    });
  });
});

describe("parseFile", () => {
  let dir: string;

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "jsonc-"));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("reads a .jsonc file and returns compact JSON", async () => {
    const file = join(dir, "config.jsonc");
    await writeFile(file, '{"a": 1, // comment\n "b": [2, 3,],}');

    expect(await parseFile(file)).toBe('{"a":1,"b":[2,3]}');
  });

  it("resolves variables from a .jsonv file", async () => {
    const file = join(dir, "config.jsonv");
    await writeFile(file, '{$port: 8080, "port": $port}');

    expect(await parseFile(file)).toBe('{"port":8080}');
  });

  it("rejects a .jsonv file with an undeclared variable", async () => {
    const file = join(dir, "invalid.jsonv");
    await writeFile(file, '{"port": $port}');

    await expect(parseFile(file)).rejects.toThrow(JsonvReferenceError);
  });
});

describe("parse — variable declarations", () => {
  it.each([
    ["{$a: 1}", "{}"],
    ["{$a: 1,}", "{}"],
    ["{$a: 1, $b: 2}", "{}"],
    ['{"x": 1, $a: 2, "y": 3}', '{"x":1,"y":3}'],
    ['{"x": 1, $a: 2,}', '{"x":1}'],
    ['{"o": {$a: 1}}', '{"o":{}}'],
    ["[{$a: 1}, 2]", "[{},2]"],
  ])("removes declarations from the output: %s", (input, expected) => {
    expect(parse(input)).toBe(expected);
  });

  it.each(["$a", "$A1", "$_a", "$a_b", "$a-b"])(
    "accepts the name %s",
    (name) => {
      expect(parse(`{${name}: 1, "x": ${name}}`)).toBe('{"x":1}');
    },
  );

  it.each(["$", "$1a", "$-a", "$ a", "$$a", "$área", "${a}", "$a.b"])(
    "rejects the name %s",
    (name) => {
      expect(() => parse(`{${name}: 1}`)).toThrow(JsoncSyntaxError);
    },
  );

  it.each([
    "{$a 1}",
    "{$a}",
    "{$a: }",
    "{$a: ,}",
    '{$a: 1 "x": 2}',
    "{$a: 1,,}",
  ])("rejects the malformed declaration %s", (input) => {
    expect(() => parse(input)).toThrow(JsoncSyntaxError);
  });

  it("rejects a declaration inside an array", () => {
    expect(() => parse('{$a: 1, "x": [$a: 2]}')).toThrow(
      /Expected COMMA or RBRACKET, got COLON/,
    );
  });

  it.each(["$a: 1", "[$a: 1]"])(
    "rejects a declaration outside an object: %s",
    (input) => {
      expect(() => parse(input)).toThrow();
    },
  );
});

describe("parse — variable references", () => {
  it.each([
    '"text"',
    '""',
    "-1.5e3",
    "0",
    "true",
    "false",
    "null",
    "{}",
    "[]",
    '{"k":1}',
    "[1,2]",
  ])("replaces a reference with the value %s", (value) => {
    expect(parse(`{$v: ${value}, "x": $v}`)).toBe(`{"x":${value}}`);
  });

  it.each([
    ['{$a: 1, "x": $a, "y": $a}', '{"x":1,"y":1}'],
    ['{$a: 1, "x": [$a, 2, $a,]}', '{"x":[1,2,1]}'],
    ['{$a: 1, "x": {"y": {"z": $a}}}', '{"x":{"y":{"z":1}}}'],
    ['{$a: 1, $b: $a, "x": $b}', '{"x":1}'],
    ['{$a: 1, $b: {"k": [$a]}, "x": $b}', '{"x":{"k":[1]}}'],
    ['{$a: 1, $A: 2, "x": [$a, $A]}', '{"x":[1,2]}'],
    ['{/* a */ $a /* b */ : /* c */ 1, // d\n "x": $a /* e */}', '{"x":1}'],
  ])("resolves %s", (input, expected) => {
    expect(parse(input)).toBe(expected);
  });

  it("does not treat $ inside strings as a reference", () => {
    expect(parse('{"$a": "$a"}')).toBe('{"$a":"$a"}');
  });

  it("compiles a realistic document", () => {
    const input = `
      // server config
      {
        $host: "localhost",
        $port: 8080,
        $origins: ["http://a.dev", "http://b.dev",],
        "server": { "host": $host, "port": $port },
        "cors": { "origins": $origins },
      }
    `;

    expect(JSON.parse(parse(input))).toEqual({
      server: { host: "localhost", port: 8080 },
      cors: { origins: ["http://a.dev", "http://b.dev"] },
    });
  });
});

describe("parse — declaration order", () => {
  it.each([
    ['{"x": $a, $a: 1}', '{"x":1}'],
    ["{$a: $b, $b: 1}", "{}"],
    ['{"x": $a, $a: $b, $b: 1}', '{"x":1}'],
    ['{"o": {"x": $a}, $a: null}', '{"o":{"x":null}}'],
  ])("resolves forward references: %s", (input, expected) => {
    expect(parse(input)).toBe(expected);
  });
});

describe("parse — variable scope", () => {
  it.each([
    ['{$a: 1, "o": {"x": $a, $a: 2}, "y": $a}', '{"o":{"x":2},"y":1}'],
    ['{$a: 1, $b: $a, "o": {$a: 2, "x": $b, "y": $a}}', '{"o":{"x":1,"y":2}}'],
    ['{$a: 1, "l": [$a, {"x": $a}]}', '{"l":[1,{"x":1}]}'],
    ['{$a: 1, "o": {$a: 2}}', '{"o":{}}'],
    ["{$a: {$a: 1}}", "{}"],
    ["[{$a: 1}, {$a: 2}]", "[{},{}]"],
  ])("resolves %s", (input, expected) => {
    expect(parse(input)).toBe(expected);
  });

  it.each(['{"o": {$a: 1}, "x": $a}', "[{$a: 1}, $a]", '[{$a: 1}, {"x": $a}]'])(
    "does not see declarations from other objects: %s",
    (input) => {
      expect(() => parse(input)).toThrow("Variable $a is not declared");
    },
  );
});

describe("parse — variable errors", () => {
  it.each(["$a", "[$a]", '{"x": $a}', "{$b: $a}", '{$a: 1, "x": $A}'])(
    "rejects a reference to an undeclared variable: %s",
    (input) => {
      expect(() => parse(input)).toThrow(JsonvReferenceError);
      expect(() => parse(input)).toThrow(/is not declared/);
    },
  );

  it.each([
    "{$a: $a}",
    "{$a: [$a]}",
    '{$a: {"x": $a}}',
    '{$a: 1, "o": {$a: $a}}',
    '{"x": $a, $a: $b, $b: [$a]}',
  ])("rejects a circular reference: %s", (input) => {
    expect(() => parse(input)).toThrow(JsonvReferenceError);
    expect(() => parse(input)).toThrow(/Circular reference/);
  });

  it.each(["{$a: 1, $a: 2}", '{"o": {$a: 1, $a: 2}}'])(
    "rejects a redeclaration: %s",
    (input) => {
      expect(() => parse(input)).toThrow(JsonvReferenceError);
      expect(() => parse(input)).toThrow("Variable $a is already declared");
    },
  );

  it("does not share variables between parse calls", () => {
    parse("{$a: 1}");

    expect(() => parse('{"x": $a}')).toThrow("Variable $a is not declared");
  });
});

describe("Parser — unused variables", () => {
  function warningsOf(input: string) {
    const parser = new Parser(input);
    parser.parse();
    return parser.warnings;
  }

  it("has no warnings when all variables are used", () => {
    expect(warningsOf('{$a: 1, "x": $a}')).toEqual([]);
  });

  it("reports unused variables and their exclusive dependencies", () => {
    expect(warningsOf("{$a: 1, $b: $a}")).toEqual([
      "Variable $a is declared but never used (position 1)",
      "Variable $b is declared but never used (position 8)",
    ]);
  });

  it("reports a shadowed variable that nobody reads", () => {
    expect(warningsOf('{$a: 1, "o": {$a: 2, "x": $a}}')).toEqual([
      "Variable $a is declared but never used (position 1)",
    ]);
  });
});

describe("parse — strict strings and numbers", () => {
  it.each(["007", "-01", '"a\nb"', '"a\tb"', '"\\x"', '"\\u12"'])(
    "rejects %j",
    (input) => {
      expect(() => parse(input)).toThrow(JsoncSyntaxError);
    },
  );

  it("accepts every valid escape", () => {
    const input = '"\\"\\\\\\/\\b\\f\\n\\r\\t\\u00e9"';

    expect(parse(input)).toBe(input);
  });
});
