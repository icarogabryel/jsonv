import { readFile } from "node:fs/promises";
import { Parser } from "./parser.js";

export { JsoncSyntaxError, JsonvReferenceError } from "./parser.js";

export interface ParseOptions {
  onWarning?: (message: string) => void;
}

export function parse(source: string, options: ParseOptions = {}): string {
  const parser = new Parser(source);
  const json = parser.parse();

  for (const warning of parser.warnings) {
    options.onWarning?.(warning);
  }

  return json;
}

export async function parseFile(
  path: string | URL,
  options?: ParseOptions,
): Promise<string> {
  return parse(await readFile(path, "utf8"), options);
}
