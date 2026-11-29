import {
  addDays,
  daysBetween,
  formatLocalDate,
  localDateOf,
  parseLocalDate,
  startOfDay,
  UsageRangeTooLongError,
} from '@domain/usage';
import type { LocalDate } from '@domain/usage';

/** The longest period an aggregation answers in one go (plan 16, B-09, S-36): three years. */
export const MAX_RANGE_DAYS = 1_096;

/** The period the screen opens on when none is asked: the last thirty days, today included. */
export const DEFAULT_RANGE_DAYS = 30;

/** The zone of a user who never recorded one — the series still has to be cut somewhere. */
export const FALLBACK_TIME_ZONE = 'UTC';

/** A period as the client asks it: two calendar days, both included, in a zone. */
export interface AskedPeriod {
  readonly from: string | null;
  readonly to: string | null;
}

/** A period resolved: its two days, and the two instants that bound it in the zone. */
export interface ResolvedPeriod {
  readonly fromDate: LocalDate;
  readonly toDate: LocalDate;
  readonly from: Date;
  /** Exclusive: the first instant of the day after [toDate]. */
  readonly to: Date;
}

/**
 * [asked] in [timeZone], with the defaults filled in: no `to` is today, no `from` is thirty days
 * before `to`. The DTO has already refused a malformed day and a `from` after `to`.
 *
 * @throws {UsageRangeTooLongError} more than {@link MAX_RANGE_DAYS} days (S-36)
 */
export function resolvePeriod(asked: AskedPeriod, timeZone: string, now: Date): ResolvedPeriod {
  const toDate =
    (asked.to === null ? null : parseLocalDate(asked.to)) ?? localDateOf(now, timeZone);
  const fromDate =
    (asked.from === null ? null : parseLocalDate(asked.from)) ??
    addDays(toDate, -(DEFAULT_RANGE_DAYS - 1));

  if (daysBetween(fromDate, toDate) > MAX_RANGE_DAYS) {
    throw new UsageRangeTooLongError(MAX_RANGE_DAYS);
  }

  return daysPeriod(fromDate, toDate, timeZone);
}

/** A period of whole days, from [fromDate] to [toDate] inclusive, as instants in [timeZone]. */
export function daysPeriod(
  fromDate: LocalDate,
  toDate: LocalDate,
  timeZone: string,
): ResolvedPeriod {
  return {
    fromDate,
    toDate,
    from: startOfDay(fromDate, timeZone),
    to: startOfDay(addDays(toDate, 1), timeZone),
  };
}

/** `YYYY-MM-DD` of each end of [period]. */
export function periodDays(period: ResolvedPeriod): { readonly from: string; readonly to: string } {
  return { from: formatLocalDate(period.fromDate), to: formatLocalDate(period.toDate) };
}
