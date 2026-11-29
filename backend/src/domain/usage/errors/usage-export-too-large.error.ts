import { DomainError } from '@domain/shared';

/**
 * An export with more rows than the ceiling (plan 16, D-10, S-51) — `422`.
 *
 * Refused before the first byte is written, never cut in the middle: a CSV that stops at the
 * ceiling would sum differently from the screen without saying so. `limit` is the ceiling, and the
 * screen offers the export by day, which is always far smaller.
 */
export class UsageExportTooLargeError extends DomainError {
  readonly code = 'USAGE_EXPORT_TOO_LARGE';
  readonly messageKey = 'usage.error.exportTooLarge';

  constructor(
    readonly limit: number,
    readonly rows: number,
  ) {
    super(`the export would have ${String(rows)} rows, more than ${String(limit)}`, { limit });
  }
}
