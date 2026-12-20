import process from "node:process";
import { parseArgs } from "node:util";
import { JsoncSyntaxError, JsonvReferenceError, parseFile } from "./index.js";

export interface CliIo {
  stdout: { write(chunk: string): unknown };
  stderr: { write(chunk: string): unknown };
}

const USAGE = `Usage: jsonv <file>

Compile a JSONV file to minified JSON and print it to stdout.

Options:
  -h, --help  Show this help
`;

export async function run(
  args: string[],
  io: CliIo = { stdout: process.stdout, stderr: process.stderr },
): Promise<number> {
  let parsed;

  try {
    parsed = parseArgs({
      args,
      allowPositionals: true,
      options: { help: { type: "boolean", short: "h" } },
    });
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;

    io.stderr.write(`jsonv: ${error.message}\n\n${USAGE}`);
    return 2;
  }

  if (parsed.values.help) {
    io.stdout.write(USAGE);
    return 0;
  }

  const [file, ...extra] = parsed.positionals;

  if (file === undefined || extra.length > 0) {
    io.stderr.write(USAGE);
    return 2;
  }

  try {
    const json = await parseFile(file, {
      onWarning: (warning) => io.stderr.write(`jsonv: warning: ${warning}\n`),
    });

    io.stdout.write(json + "\n");
    return 0;
  } catch (error) {
    if (
      error instanceof JsoncSyntaxError ||
      error instanceof JsonvReferenceError
    ) {
      io.stderr.write(`jsonv: ${file}: ${error.message}\n`);
      return 1;
    }

    if (error instanceof Error) {
      io.stderr.write(`jsonv: ${error.message}\n`);
      return 1;
    }

    throw error;
  }
}
