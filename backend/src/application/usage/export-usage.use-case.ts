import { formatLocalDate, UsageExportTooLargeError } from '@domain/usage';
import type { Clock } from '@domain/shared';
import type { ExportLevel, ExportRow, UsageRepository } from './ports/usage-repository.port';
import type { QueryUsageUseCase, UsageQuery } from './query-usage.use-case';
import { resolvePeriod } from './usage-period';

/** The most rows an export carries (plan 16, D-10). The export by day is always far smaller. */
export const EXPORT_MAX_ROWS = 100_000;

/** An export ready to stream: its rows, and the name of the file. */
export interface UsageExport {
  readonly fileName: string;
  readonly timeZone: string;
  readonly rows: AsyncIterable<ExportRow>;
}

/**
 * `GET /usage/export.csv` (plan 16, B-10, D-10): the caller's turns of the period, with the same
 * filters and the same scope as the breakdown — so the CSV never sums differently from the screen
 * (S-52) — by turn or by day.
 *
 * The rows are counted before the first byte: past {@link EXPORT_MAX_ROWS} the export is refused,
 * never cut in the middle (S-51). It is not written to the trail — it is the user reading their own
 * numbers, with no content (D-10).
 */
export class ExportUsageUseCase {
  constructor(
    private readonly repository: UsageRepository,
    private readonly queries: QueryUsageUseCase,
    private readonly clock: Clock,
  ) {}

  /** @throws {UsageExportTooLargeError} more rows than {@link EXPORT_MAX_ROWS} */
  async execute(userId: string, query: UsageQuery, level: ExportLevel): Promise<UsageExport> {
    const timeZone = await this.queries.zoneOf(userId, query.timeZone);
    const period = resolvePeriod(query, timeZone, this.clock.now());
    const scope = this.queries.scopeOf(userId, period, query);
    const count = await this.repository.exportCount(scope, level, timeZone);

    if (count > EXPORT_MAX_ROWS) {
      throw new UsageExportTooLargeError(EXPORT_MAX_ROWS, count);
    }

    const zone = timeZone.replaceAll('/', '-');
    return {
      fileName: `usage-${formatLocalDate(period.fromDate)}-${formatLocalDate(period.toDate)}-${zone}-${level}.csv`,
      timeZone,
      rows: this.repository.exportRows(scope, level, timeZone),
    };
  }
}
