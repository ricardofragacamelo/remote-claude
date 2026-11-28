import type { LogEntry } from '@remote-claude/contracts';

import type { UserId } from '@domain/auth';
import { LogTrailUnavailableError } from '@domain/diagnostics';
import type { LogFilter } from '@domain/diagnostics';
import type { Clock } from '@domain/shared';
import { compile } from './log-reading';
import type { LogReading } from './log-reading';
import type { LogTrail } from './ports/log-trail.port';

/** The most lines one export carries (plan 18, D-07). */
export const EXPORT_MAX_LINES = 20_000;

/** The most bytes one export carries, its lines serialised (plan 18, D-07). */
export const EXPORT_MAX_BYTES = 10 * 1024 * 1024;

/** Where an export was cut, and by which ceiling. */
export interface ExportCut {
  /** How many lines the export carries. */
  readonly count: number;
  /** The ceiling that cut it — {@link EXPORT_MAX_LINES} lines, or {@link EXPORT_MAX_BYTES} bytes. */
  readonly limit: number;
}

/** One export, ready to be written: its lines serialised, oldest first. */
export interface LogExport {
  readonly lines: readonly string[];
  readonly cut: ExportCut | null;
  /** The period it covers — the filter's, or the lines' when the filter has none. */
  readonly from: string | null;
  readonly to: string | null;
}

/**
 * The export of a cut of the backend's log (plan 18, B-14, D-07): the lines of the filter, oldest
 * first, through the same redaction as the page, up to a ceiling — and, past it, cut and said.
 *
 * It is the only way the log of every user leaves the machine in a file, so **every** export is
 * written to the trail — with the filter, without the text of its search, and the count, never a
 * line (S-48) — **before** the first byte goes; without the trail, nothing goes (`503`).
 */
export class ExportLogsUseCase {
  constructor(
    private readonly reading: LogReading,
    private readonly trail: LogTrail,
    private readonly clock: Clock,
  ) {}

  /**
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   * @throws {LogTrailUnavailableError} the trail did not record it — and nothing is exported
   */
  async execute(caller: UserId, filter: LogFilter): Promise<LogExport> {
    this.reading.requireOperator(caller);
    const collected = this.collect(filter);

    await this.record(caller, filter, collected);

    return {
      ...collected,
      from: filter.from?.toISOString() ?? collected.first?.time ?? null,
      to: filter.to?.toISOString() ?? collected.last?.time ?? null,
    };
  }

  private collect(filter: LogFilter): {
    lines: string[];
    cut: ExportCut | null;
    first: LogEntry | undefined;
    last: LogEntry | undefined;
  } {
    const compiled = compile(filter);
    const lines: string[] = [];
    let bytes = 0;
    let first: LogEntry | undefined;
    let last: LogEntry | undefined;

    for (const line of this.reading.store.scan({ direction: 'forward', from: 0 })) {
      const entry = this.reading.match(compiled, line);
      if (entry === null) {
        continue;
      }

      const text = JSON.stringify(entry);
      const size = Buffer.byteLength(text, 'utf8') + 1;
      const limit = this.ceilingCrossed(lines.length, bytes + size);

      if (limit !== null) {
        return { lines, cut: { count: lines.length, limit }, first, last };
      }

      lines.push(text);
      bytes += size;
      first ??= entry;
      last = entry;
    }

    return { lines, cut: null, first, last };
  }

  /** The ceiling one more line would cross, or `null`. */
  private ceilingCrossed(lines: number, bytes: number): number | null {
    if (lines >= EXPORT_MAX_LINES) {
      return EXPORT_MAX_LINES;
    }

    return bytes > EXPORT_MAX_BYTES ? EXPORT_MAX_BYTES : null;
  }

  private async record(
    caller: UserId,
    filter: LogFilter,
    collected: { lines: readonly string[]; cut: ExportCut | null },
  ): Promise<void> {
    try {
      await this.trail.execute({
        userId: caller,
        kind: 'diagnostics.logsExported',
        subjectId: 'backend',
        subjectLabel: 'backend',
        details: {
          filter: describedFilter(filter),
          count: collected.lines.length,
          truncated: collected.cut !== null,
        },
        at: this.clock.now(),
      });
    } catch (error) {
      throw new LogTrailUnavailableError(error);
    }
  }
}

/**
 * The filter as the trail keeps it: every field but the text of the search, which says only that
 * there was one — what somebody searched for may be the secret itself.
 */
export function describedFilter(filter: LogFilter): Readonly<Record<string, unknown>> {
  const { q, from, to, ...rest } = filter;

  return {
    ...rest,
    ...(from === undefined ? {} : { from: from.toISOString() }),
    ...(to === undefined ? {} : { to: to.toISOString() }),
    ...(q === undefined || q.trim() === '' ? {} : { searched: true }),
  };
}
