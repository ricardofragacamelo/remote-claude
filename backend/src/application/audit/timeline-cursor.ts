import { z } from 'zod';

import { INVOCATION_SORTS, SORT_ORDERS } from './ports/audit-invocation.reader';
import type {
  InvocationPosition,
  InvocationSort,
  SortOrder,
} from './ports/audit-invocation.reader';

/** Which kinds of item a timeline brings. */
export interface TimelineTypes {
  readonly invocations: boolean;
  readonly events: boolean;
}

/**
 * Where a timeline stopped, in both trails (plan 14, D-03, D-11).
 *
 * The **ceiling** is the snapshot the first page fixed — the highest `seq` of each trail then — and
 * every following page reads below it: a line written while somebody pages does not enter the window
 * already read. Each trail keeps its own position, so neither repeats nor skips an item (S-43); a
 * trail with nothing left is `done`.
 */
export interface TimelineCursor {
  readonly sort: InvocationSort;
  readonly order: SortOrder;
  readonly types: TimelineTypes;
  readonly ceiling: { readonly entries: number; readonly events: number };
  readonly invocations: InvocationPosition | 'done' | null;
  readonly events: number | 'done' | null;
}

const seq = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

const position = z.strictObject({
  phase: z.enum(['keyed', 'unkeyed']),
  key: z.union([z.string().max(4_096), z.number().int().min(0), z.null()]),
  seq,
});

const cursorSchema = z.strictObject({
  v: z.literal(1),
  sort: z.enum(INVOCATION_SORTS),
  order: z.enum(SORT_ORDERS),
  types: z.strictObject({ invocations: z.boolean(), events: z.boolean() }),
  ceiling: z.strictObject({ entries: seq, events: seq }),
  invocations: z.union([position, z.literal('done'), z.null()]),
  events: z.union([seq, z.literal('done'), z.null()]),
});

/** Why a cursor was refused — said to the client as a field of `INVALID_INPUT`. */
export type CursorProblem = 'malformed' | 'otherSort';

/** The cursor as the client keeps it: opaque, base64url of a small JSON. */
export function encodeTimelineCursor(cursor: TimelineCursor): string {
  return Buffer.from(JSON.stringify({ v: 1, ...cursor }), 'utf8').toString('base64url');
}

/**
 * The cursor a client sent back, checked against the sort it is reused with.
 *
 * A half that does not decode is `malformed`, whatever the other half says (S-48); a cursor of
 * another sort, order or set of types is `otherSort` — its positions mean nothing here (S-157).
 */
export function decodeTimelineCursor(
  text: string,
  expected: {
    readonly sort: InvocationSort;
    readonly order: SortOrder;
    readonly types: TimelineTypes;
  },
): TimelineCursor | CursorProblem {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    return 'malformed';
  }

  const result = cursorSchema.safeParse(parsed);
  if (!result.success) {
    return 'malformed';
  }

  const { sort, order, types, ceiling, invocations, events } = result.data;
  const cursor: TimelineCursor = { sort, order, types, ceiling, invocations, events };
  const sameSort =
    cursor.sort === expected.sort &&
    cursor.order === expected.order &&
    cursor.types.invocations === expected.types.invocations &&
    cursor.types.events === expected.types.events;

  return sameSort ? cursor : 'otherSort';
}

/** The head both trails were at, as the live trail is told to follow from (plan 14, D-12). */
export function encodeHead(head: { readonly entries: number; readonly events: number }): string {
  return `a.${String(head.entries)}.${String(head.events)}`;
}

/** A head the client sent, or `null` when it is not one. */
export function decodeHead(
  text: string,
): { readonly entries: number; readonly events: number } | null {
  const match = /^a\.(\d{1,15})\.(\d{1,15})$/.exec(text);
  return match === null ? null : { entries: Number(match[1]), events: Number(match[2]) };
}
