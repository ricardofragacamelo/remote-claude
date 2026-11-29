import { Injectable } from '@nestjs/common';
import type { PipeTransform } from '@nestjs/common';
import { z } from 'zod';
import type { ZodType } from 'zod';

import { BREAKDOWN_DIMENSIONS, BREAKDOWN_SORTS } from '@application/usage';
import { compareDates, isTimeZone, parseLocalDate } from '@domain/usage';
import type { ErrorDetail } from '@shared/errors/error-catalogue';
import { InputValidationError } from '@shared/errors/input-validation.error';

/** A calendar day, `YYYY-MM-DD`, that exists. */
const day = z.string().refine((text) => parseLocalDate(text) !== null, { message: 'not a day' });

/** An IANA zone this runtime knows. */
const zone = z.string().max(64).refine(isTimeZone, { message: 'not a time zone' });

/** One value or several of the same parameter (`?model=a&model=b`), as a list. */
const many = z
  .union([z.string().min(1).max(200), z.array(z.string().min(1).max(200)).max(32)])
  .transform((value) => (Array.isArray(value) ? value : [value]));

/** The filters every read of the screen takes (plan 16, B-03). */
const filterFields = {
  from: day.optional(),
  to: day.optional(),
  tz: zone.optional(),
  model: many.optional(),
  folder: z.string().min(1).max(4_096).optional(),
};

export const summaryQuerySchema = z.object(filterFields);
export type SummaryQuery = z.infer<typeof summaryQuerySchema>;

export const timeseriesQuerySchema = z.object({
  ...filterFields,
  granularity: z.enum(['day', 'week', 'month']).optional(),
});
export type TimeseriesQuery = z.infer<typeof timeseriesQuerySchema>;

/** The default page of a breakdown, and the ceiling of one. */
export const BREAKDOWN_DEFAULT_LIMIT = 50;
export const BREAKDOWN_MAX_LIMIT = 200;

export const breakdownQuerySchema = z.object({
  ...filterFields,
  dimension: z.enum(BREAKDOWN_DIMENSIONS),
  q: z.string().min(1).max(200).optional(),
  sort: z.enum(BREAKDOWN_SORTS).default('cost'),
  order: z.enum(['asc', 'desc']).default('desc'),
  cursor: z.string().min(1).max(512).optional(),
  limit: z.coerce.number().int().min(1).max(BREAKDOWN_MAX_LIMIT).default(BREAKDOWN_DEFAULT_LIMIT),
});
export type BreakdownQuery = z.infer<typeof breakdownQuerySchema>;

export const facetsQuerySchema = z.object({
  from: day.optional(),
  to: day.optional(),
  tz: zone.optional(),
});
export type FacetsQuery = z.infer<typeof facetsQuerySchema>;

export const exportQuerySchema = z.object({
  ...filterFields,
  level: z.enum(['turn', 'day']).default('turn'),
});
export type ExportQuery = z.infer<typeof exportQuerySchema>;

export const detailQuerySchema = z.object({ cursor: z.string().min(1).max(512).optional() });
export type DetailQuery = z.infer<typeof detailQuerySchema>;

/** The body of `PUT /usage/settings` (plan 16, B-13, S-63, S-65). */
export const settingsBodySchema = z.strictObject({
  timeZone: z.string().min(1).max(64),
  rate: z
    .strictObject({
      currency: z.string().regex(/^[A-Z]{3}$/),
      value: z
        .string()
        .regex(/^\d{1,13}(\.\d{1,6})?$/)
        .refine((text) => Number(text) > 0, { message: 'must be positive' }),
      informedOn: day,
    })
    .nullable(),
});
export type SettingsBody = z.infer<typeof settingsBodySchema>;

/**
 * Validates a query of the screen and reports **every** invalid field at once — the period out of
 * order included, which a refinement of the whole object would only check once every field were
 * valid (S-37): a malformed day, an unknown zone, an unknown granularity and a `from` after `to` all
 * go back in one `details[]`.
 */
/** The period of [value] out of order — `from` after `to` — as one detail, or none. */
function periodOrderDetails(value: unknown): ErrorDetail[] {
  const raw = (value ?? {}) as { readonly from?: unknown; readonly to?: unknown };
  const from = typeof raw.from === 'string' ? parseLocalDate(raw.from) : null;
  const to = typeof raw.to === 'string' ? parseLocalDate(raw.to) : null;
  return from !== null && to !== null && compareDates(from, to) > 0
    ? [{ field: 'from', rule: 'periodOutOfOrder' }]
    : [];
}

/**
 * Validates a query of the screen and reports **every** invalid field at once — the period out of
 * order included, which a refinement of the whole object would only check once every field were
 * valid (S-37): a malformed day, an unknown zone, an unknown granularity and a `from` after `to` all
 * go back in one `details[]`.
 */
@Injectable()
export class UsageQueryPipe<
  T extends { readonly from?: string | undefined; readonly to?: string | undefined },
> implements PipeTransform<unknown, T> {
  constructor(private readonly fields: ZodType<T>) {}

  transform(value: unknown): T {
    const details = periodOrderDetails(value);
    const parsed = this.fields.safeParse(value);

    if (parsed.success && details.length === 0) {
      return parsed.data;
    }

    const issues = parsed.success ? [] : parsed.error.issues;
    throw new InputValidationError([
      ...issues.map((issue) => ({
        field: issue.path.map((segment) => String(segment)).join('.'),
        rule: issue.code,
      })),
      ...details,
    ]);
  }
}
