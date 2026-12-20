import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run } from "../src/cli.js";

function capture() {
  const out: string[] = [];
  const err: string[] = [];

  return {
    io: {
      stdout: { write: (chunk: string) => out.push(chunk) },
      stderr: { write: (chunk: string) => err.push(chunk) },
    },
    stdout: () => out.join(""),
    stderr: () => err.join(""),
  };
}

let dir: string;

async function fixture(name: string, content: string) {
  const file = join(dir, name);
  await writeFile(file, content);
  return file;
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "jsonv-cli-"));
});

afterAll(async () => {
  await rm(dir, { recursive: true, force: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cli — success", () => {
  it("prints the compiled JSON to stdout and exits 0", async () => {
    const file = await fixture("ok.jsonv", '{$a: 1, "x": $a}');
    const cli = capture();

    expect(await run([file], cli.io)).toBe(0);
    expect(cli.stdout()).toBe('{"x":1}\n');
    expect(cli.stderr()).toBe("");
  });

  it("prints warnings to stderr and still exits 0", async () => {
    const file = await fixture("warn.jsonv", '{$a: 1, "x": 2}');
    const cli = capture();

    expect(await run([file], cli.io)).toBe(0);
    expect(cli.stdout()).toBe('{"x":2}\n');
    expect(cli.stderr()).toBe(
      "jsonv: warning: Variable $a is declared but never used (position 1)\n",
    );
  });

  it("writes to the process streams by default", async () => {
    const stdout = vi
      .spyOn(process.stdout, "write")
      .mockImplementation(() => true);
    const stderr = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
    const file = await fixture("default.jsonv", '{$a: 1, $b: 2, "x": $a}');

    expect(await run([file])).toBe(0);
    expect(stdout).toHaveBeenCalledWith('{"x":1}\n');
    expect(stderr).toHaveBeenCalledWith(
      expect.stringContaining("warning: Variable $b"),
    );
  });
});

describe("cli — errors", () => {
  it("reports a syntax error with the file name and exits 1", async () => {
    const file = await fixture("syntax.jsonv", '{"a" 1}');
    const cli = capture();

    expect(await run([file], cli.io)).toBe(1);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toContain(`jsonv: ${file}: Expected COLON`);
  });

  it("reports an undeclared variable and exits 1", async () => {
    const file = await fixture("undeclared.jsonv", '{"a": $b}');
    const cli = capture();

    expect(await run([file], cli.io)).toBe(1);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toBe(`jsonv: ${file}: Variable $b is not declared\n`);
  });

  it("reports a circular reference and exits 1", async () => {
    const file = await fixture("circular.jsonv", "{$a: $a}");
    const cli = capture();

    expect(await run([file], cli.io)).toBe(1);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toBe(
      `jsonv: ${file}: Circular reference in variable $a\n`,
    );
  });

  it("reports a missing file and exits 1", async () => {
    const cli = capture();

    expect(await run([join(dir, "missing.jsonv")], cli.io)).toBe(1);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toMatch(/^jsonv: ENOENT/);
  });
});

describe("cli — usage", () => {
  it.each([["--help"], ["-h"]])("%s prints usage to stdout", async (flag) => {
    const cli = capture();

    expect(await run([flag], cli.io)).toBe(0);
    expect(cli.stdout()).toMatch(/^Usage: jsonv <file>/);
    expect(cli.stderr()).toBe("");
  });

  it("exits 2 with usage when no file is given", async () => {
    const cli = capture();

    expect(await run([], cli.io)).toBe(2);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toMatch(/^Usage: jsonv <file>/);
  });

  it("exits 2 when more than one file is given", async () => {
    const cli = capture();

    expect(await run(["a.jsonv", "b.jsonv"], cli.io)).toBe(2);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toMatch(/^Usage: jsonv <file>/);
  });

  it("exits 2 on an unknown option", async () => {
    const cli = capture();

    expect(await run(["--nope"], cli.io)).toBe(2);
    expect(cli.stdout()).toBe("");
    expect(cli.stderr()).toMatch(/^jsonv: .*--nope/);
  });
});
