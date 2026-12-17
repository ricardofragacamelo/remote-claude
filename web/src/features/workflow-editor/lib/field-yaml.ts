import { parse, stringify } from 'yaml';

/** A value as the text of a workflow writes it — what "edit as text" starts from. */
export function valueAsYaml(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }
  return stringify(value).trimEnd();
}

/** What a piece of text reads as: the value, or why it does not read. */
export type YamlReading =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly line: number | null };

/** Reads the text of one field back; empty is "no value". */
export function readYaml(text: string): YamlReading {
  if (text.trim() === '') {
    return { ok: true, value: undefined };
  }
  try {
    return { ok: true, value: parse(text) as unknown };
  } catch (error) {
    const line = (error as { linePos?: readonly { line: number }[] }).linePos?.[0]?.line ?? null;
    return { ok: false, line };
  }
}
