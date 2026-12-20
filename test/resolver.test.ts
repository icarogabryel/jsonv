/// <reference types="node" />

import { describe, expect, it } from "vitest";
import { JsonvReferenceError, parse } from "../src/index.js";
import { Parser } from "../src/parser.js";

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
