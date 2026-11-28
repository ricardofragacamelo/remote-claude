import { z } from 'zod';

import { LOG_LEVELS } from '@domain/diagnostics';
import type { LogFilter } from '@domain/diagnostics';

const level = z.enum(LOG_LEVELS);

/** A list that arrives as `warn,error` in a query string, or as an array — the same list either way. */
const levelList = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',') : value),
  z.array(level).min(1).max(LOG_LEVELS.length),
);

/**
 * The fields of the `LogFilter` of the contract (plan 18, B-04) — **one** validation for the query
 * string of `GET /diagnostics/logs*` and for the `filter` of `diag.logs.follow`, so the page and the
 * live follow can never disagree about which lines a filter means. Everything invalid is
 * `INVALID_INPUT`, with every field in `details[]`.
 */
export const logFilterFields = {
  level: level.optional(),
  levels: levelList.optional(),
  module: z.string().min(1).max(64).optional(),
  op: z.string().min(1).max(128).optional(),
  traceId: z.string().min(1).max(128).optional(),
  sessionId: z.string().min(1).max(128).optional(),
  userId: z.string().min(1).max(256).optional(),
  /** Literal terms, never a pattern (D-05); above 200 characters, refused (S-50). */
  q: z.string().max(200).optional(),
  /** Included. */
  from: z.iso.datetime({ offset: true }).optional(),
  /** Excluded. */
  to: z.iso.datetime({ offset: true }).optional(),
};

/** What {@link logFilterFields} validate, before it becomes the domain's filter. */
export type LogFilterPayload = z.infer<z.ZodObject<typeof logFilterFields>>;

/**
 * A period that ends before it starts is the client's mistake (S-42), and an empty page would hide
 * it. Compared as instants — two offsets make the order of the text lie.
 */
export function periodInOrder(filter: {
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}): boolean {
  return (
    filter.from === undefined ||
    filter.to === undefined ||
    Date.parse(filter.from) <= Date.parse(filter.to)
  );
}

/** Where a period out of order is reported. */
export const PERIOD_OUT_OF_ORDER = { path: ['to'], message: 'the period ends before it starts' };

/** The `filter` of `diag.logs.follow`. */
export const logFilterSchema = z.object(logFilterFields).refine(periodInOrder, PERIOD_OUT_OF_ORDER);

/** A validated filter, as the domain reads it. */
export function toLogFilter(payload: LogFilterPayload): LogFilter {
  const { from, to, ...rest } = payload;
  const kept = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined),
  ) as Omit<LogFilter, 'from' | 'to'>;

  return {
    ...kept,
    ...(from === undefined ? {} : { from: new Date(from) }),
    ...(to === undefined ? {} : { to: new Date(to) }),
  };
}
