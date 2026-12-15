import { readFile } from "node:fs/promises";
import { Parser } from "./parser.js";
export { JsoncSyntaxError, JsonvReferenceError } from "./parser.js";

export function parse(source: string): string {
  return new Parser(source).parse();
}

export async function parseFile(path: string): Promise<string> {
  return parse(await readFile(path, "utf-8"));
}
