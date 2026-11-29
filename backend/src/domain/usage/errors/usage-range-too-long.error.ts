import { DomainError } from '@domain/shared';

/**
 * A period longer than an aggregation answers (plan 16, B-09, S-36) — `422`.
 *
 * The request is well formed; what it asks is a period the series and the breakdown refuse to scan
 * in one go. `maxDays` is what the screen says to shorten it to, or to group by week instead.
 */
export class UsageRangeTooLongError extends DomainError {
  readonly code = 'USAGE_RANGE_TOO_LONG';
  readonly messageKey = 'usage.error.rangeTooLong';

  constructor(readonly maxDays: number) {
    super(`the period asked is longer than ${String(maxDays)} days`, { maxDays });
  }
}
