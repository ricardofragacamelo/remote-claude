/**
 * The input of a tool as the screen draws it: the JSON, indented — the one place it is drawn, and it
 * never reads a field of it (plan 14, B-21, D-15).
 */
export function prettyJson(input: Readonly<Record<string, unknown>>): string {
  return JSON.stringify(input, null, 2);
}
