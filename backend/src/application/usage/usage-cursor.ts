import { UsageCursorInvalidError } from '@domain/usage';

/**
 * A cursor as the client carries it: an opaque base64url of a small JSON object. Opaque on purpose
 * — the client sends it back and never builds one — and checked on the way in, so a cursor of
 * another query or a hand-made one is a `400`, never a query that silently starts somewhere else.
 */
export function encodeCursor(value: Readonly<Record<string, unknown>>): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

/**
 * [cursor] read back, with [check] saying whether it is the shape this query hands out.
 *
 * @throws {UsageCursorInvalidError} not a cursor of this query
 */
export function decodeCursor<T>(cursor: string, check: (value: unknown) => value is T): T {
  let value: unknown;

  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as unknown;
  } catch {
    // Not JSON at all is the same answer as JSON of the wrong shape: not one of our cursors.
    throw new UsageCursorInvalidError();
  }

  if (!check(value)) {
    throw new UsageCursorInvalidError();
  }

  return value;
}

/** Whether [value] is a plain object — the start of every check of a cursor. */
export function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Whether [value] is an instant written by `toISOString()`. */
export function isInstant(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}
