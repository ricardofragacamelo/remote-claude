import { DomainError } from '@domain/shared';

/**
 * A zone the database does not know (plan 16, B-13, S-63) — `400`. Checked against
 * `pg_timezone_names`, the same base every query cuts days with.
 */
export class UsageTimeZoneUnknownError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'usage.error.timeZoneUnknown';

  constructor(readonly timeZone: string) {
    super(`the database knows no time zone called ${timeZone}`, { field: 'timeZone', timeZone });
  }
}
