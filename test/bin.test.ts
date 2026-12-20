import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";

const { run } = vi.hoisted(() => ({ run: vi.fn() }));

vi.mock("../src/cli.js", () => ({ run }));

// bin.ts runs on import, so each test loads a fresh copy of it.
async function runBin(...args: string[]) {
  process.argv = ["node", "jsonv", ...args];
  vi.resetModules();
  await import("../src/bin.js");
}

describe("bin", () => {
  const originalArgv = process.argv;
  const originalExitCode = process.exitCode;

  beforeEach(() => {
    run.mockReset();
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
  });

  it("passes the command line arguments to run", async () => {
    run.mockResolvedValue(0);

    await runBin("config.jsonv", "--help");

    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith(["config.jsonv", "--help"]);
  });

  it.each([0, 1, 2])(
    "exits with the code returned by run (%i)",
    async (code) => {
      run.mockResolvedValue(code);

      await runBin("config.jsonv");

      await vi.waitFor(() => expect(process.exitCode).toBe(code));
    },
  );

  it("prints unexpected errors and exits 1", async () => {
    const error = new Error("boom");
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    run.mockRejectedValue(error);

    await runBin("config.jsonv");

    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(consoleError).toHaveBeenCalledWith(error);
  });

  it("keeps the node shebang on the first line", async () => {
    const source = await readFile(
      new URL("../src/bin.ts", import.meta.url),
      "utf8",
    );

    expect(source.split("\n")[0]).toBe("#!/usr/bin/env node");
  });
});
