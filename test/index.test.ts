import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as api from "../src/index.js";
import {
  JsoncSyntaxError,
  JsonvReferenceError,
  parse,
  parseFile,
  type ParseOptions,
} from "../src/index.js";

describe("package entry point", () => {
  it("exports exactly the public API", () => {
    expect(Object.keys(api).sort()).toEqual([
      "JsoncSyntaxError",
      "JsonvReferenceError",
      "parse",
      "parseFile",
    ]);
  });

  it.each([
    ["JsoncSyntaxError", JsoncSyntaxError],
    ["JsonvReferenceError", JsonvReferenceError],
  ])("%s extends Error and sets its name", (name, ErrorClass) => {
    const error = new ErrorClass("message");

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe(name);
    expect(error.message).toBe("message");
  });
});

describe("parse — onWarning", () => {
  it("reports each unused variable, in source order", () => {
    const warnings: string[] = [];
    const options: ParseOptions = {
      onWarning: (message) => warnings.push(message),
    };

    expect(parse("{$a: 1, $b: $a}", options)).toBe("{}");
    expect(warnings).toEqual([
      "Variable $a is declared but never used (position 1)",
      "Variable $b is declared but never used (position 8)",
    ]);
  });

  it("is not called when every variable is used", () => {
    const warnings: string[] = [];

    parse('{$a: 1, "x": $a}', { onWarning: (m) => warnings.push(m) });

    expect(warnings).toEqual([]);
  });

  it("does not change the output", () => {
    const input = '{$a: 1, $b: 2, "x": $a}';

    expect(parse(input, { onWarning: () => {} })).toBe(parse(input));
  });
});

describe("parseFile — file input", () => {
  let dir: string;

  async function fixture(name: string, content: string | Uint8Array) {
    const file = join(dir, name);
    await writeFile(file, content);
    return file;
  }

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "jsonv-index-"));
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("accepts a file URL", async () => {
    const file = await fixture("url.jsonv", '{$a: 1, "x": $a}');

    expect(await parseFile(pathToFileURL(file))).toBe('{"x":1}');
  });

  it("reads the file as UTF-8", async () => {
    const file = await fixture("utf8.jsonv", '{$n: "café ☕", "n": $n}');

    expect(await parseFile(file)).toBe('{"n":"café ☕"}');
  });

  it("ignores a UTF-8 BOM", async () => {
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const body = new TextEncoder().encode('{"a":1}');
    const file = await fixture("bom.jsonv", new Uint8Array([...bom, ...body]));

    expect(await parseFile(file)).toBe('{"a":1}');
  });

  it("handles CRLF line endings", async () => {
    const file = await fixture(
      "crlf.jsonv",
      '{\r\n$a: 1, // c\r\n"x": $a\r\n}',
    );

    expect(await parseFile(file)).toBe('{"x":1}');
  });

  it("forwards onWarning", async () => {
    const file = await fixture("warn.jsonv", '{$a: 1, "x": 2}');
    const warnings: string[] = [];

    await parseFile(file, { onWarning: (m) => warnings.push(m) });

    expect(warnings).toEqual([
      "Variable $a is declared but never used (position 1)",
    ]);
  });

  it("rejects a missing file", async () => {
    await expect(parseFile(join(dir, "missing.jsonv"))).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("rejects invalid syntax", async () => {
    const file = await fixture("syntax.jsonv", '{"a" 1}');

    await expect(parseFile(file)).rejects.toThrow(JsoncSyntaxError);
  });

  it("rejects a circular reference", async () => {
    const file = await fixture("circular.jsonv", "{$a: $a}");

    await expect(parseFile(file)).rejects.toThrow(/Circular reference/);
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
