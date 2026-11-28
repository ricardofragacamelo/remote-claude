import { agoFrom } from '@/shared/lib/relative-time';
import type { LogEntry, TimeMode } from '../types/logs';

/** What the redaction leaves where it removed something — a mark, never what was there (S-60). */
export const REDACTED = '[REDACTED]';

/** How many characters of a `traceId` the row shows; the whole one is in the line's JSON. */
const SHORT_TRACE = 8;

/** The start of a `traceId`, enough to tell two apart in a column. */
export function shortTrace(traceId: string): string {
  return traceId.length <= SHORT_TRACE ? traceId : traceId.slice(0, SHORT_TRACE);
}

/** Whether a value is the mark the redaction left. */
export function isRedacted(value: unknown): boolean {
  return value === REDACTED;
}

/**
 * The time of a line: this browser's clock, UTC, or how long ago — the three ways the list can be
 * read (plan 18, B-17). Milliseconds kept: a chain of I/O happens inside one second.
 */
export function formatTime(iso: string, mode: TimeMode, locale: string, now: Date): string {
  const time = new Date(iso);

  if (Number.isNaN(time.getTime())) {
    return iso;
  }

  if (mode === 'relative') {
    return agoFrom(iso, now, locale);
  }

  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    hour12: false,
    ...(mode === 'utc' ? { timeZone: 'UTC' } : {}),
  }).format(time);
}

/** A clock time of the day, as the header of the list says "since HH:MM". */
export function clockTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
}

/**
 * The whole line as the backend wrote it — the structured part first, then every other field — the
 * JSON a "copy line" copies and the tree shows.
 */
export function lineObject(entry: LogEntry): Readonly<Record<string, unknown>> {
  const head: Record<string, unknown> = { ...entry };

  // Where the line sits in the buffer and how many marks it carries are the product's, not the
  // backend's line.
  delete head['cursor'];
  delete head['redacted'];
  delete head['fields'];

  return { ...head, ...entry.fields };
}

/** The line as one line of JSON — what "copy line" and "copy the visible lines" write. */
export function lineJson(entry: LogEntry): string {
  return JSON.stringify(lineObject(entry));
}

/** The path of a value inside the line, as code would reach it: `payload.items[0].name`. */
export function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') {
    return `${parent}[${String(key)}]`;
  }

  const plain = /^[A-Za-z_$][\w$]*$/.test(key);

  if (parent === '') {
    return plain ? key : `[${JSON.stringify(key)}]`;
  }

  return plain ? `${parent}.${key}` : `${parent}[${JSON.stringify(key)}]`;
}

/** A value as a person copies it: text as it is, anything else as JSON. */
export function copyText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** Whether a value opens into children in the tree. */
export function isBranch(value: unknown): value is Readonly<Record<string, unknown>> | unknown[] {
  return typeof value === 'object' && value !== null;
}

/** The children of a branch, by key — an index for a list. */
export function childrenOf(
  value: Readonly<Record<string, unknown>> | readonly unknown[],
): readonly (readonly [string | number, unknown])[] {
  return Array.isArray(value)
    ? value.map((child, index) => [index, child] as const)
    : Object.entries(value);
}
