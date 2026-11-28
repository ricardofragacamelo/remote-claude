import { z } from 'zod';

import { LOG_LEVELS } from '@domain/diagnostics';
import { logFilterFields, PERIOD_OUT_OF_ORDER, periodInOrder } from '../../log-filter.payload';

/** A cursor as the client sends it back — opaque, and decoded by the use case (S-16). */
const cursorText = z.string().min(1).max(64);

/** The default page, and the ceiling of one (plan 18, B-04). */
export const LOG_PAGE_DEFAULT_LIMIT = 200;
export const LOG_PAGE_MAX_LIMIT = 1_000;

/**
 * What `GET /diagnostics/logs` may be asked: the filter, one cursor — `before` or `after`, never both
 * — and how many lines (S-41, S-42).
 */
export const logPageQuerySchema = z
  .object({
    ...logFilterFields,
    before: cursorText.optional(),
    after: cursorText.optional(),
    limit: z.coerce.number().int().min(1).max(LOG_PAGE_MAX_LIMIT).default(LOG_PAGE_DEFAULT_LIMIT),
  })
  .refine(periodInOrder, PERIOD_OUT_OF_ORDER)
  .refine((query) => query.before === undefined || query.after === undefined, {
    path: ['before'],
    message: 'a page is asked before a line or after one, never both',
  });

export type LogPageQuery = z.infer<typeof logPageQuerySchema>;

/** What the facets and the export may be asked: the filter alone. */
export const logFilterQuerySchema = z
  .object(logFilterFields)
  .refine(periodInOrder, PERIOD_OUT_OF_ORDER);

export type LogFilterQuery = z.infer<typeof logFilterQuerySchema>;

/** A `traceId`, as the trace route takes it. */
export const traceIdSchema = z.string().min(1).max(128);

/**
 * The body of `PUT /diagnostics/log-level`: a level, and **nothing else** — the level has no
 * deadline (D-06), and a duration sent anyway is the client's mistake, never ignored (S-53).
 */
export const logLevelBodySchema = z.strictObject({ level: z.enum(LOG_LEVELS) });

export type LogLevelBody = z.infer<typeof logLevelBodySchema>;

/** What `POST /diagnostics/health/run` may be asked: every check, or the ones named (S-88). */
export const healthRunBodySchema = z
  .object({ checks: z.array(z.string().min(1).max(128)).max(100).optional() })
  .strict();

export type HealthRunBody = z.infer<typeof healthRunBodySchema>;
