import type {
  DiagnosticsLogFacetsPayload,
  DiagnosticsLogPagePayload,
  DiagnosticsLogTracePayload,
  LogEntry,
  LogFacet,
} from '@remote-claude/contracts';

import type { UserId } from '@domain/auth';
import {
  LOG_LEVELS,
  LogCursor,
  LogCursorInvalidError,
  pairIoEdges,
  redactText,
} from '@domain/diagnostics';
import type { LogFilter } from '@domain/diagnostics';
import { compile } from './log-reading';
import type { CompiledFilter, LogReading } from './log-reading';
import type { LogScan } from './ports/log-store.port';

/** What a page of the log is asked with — the cursors still as the client sent them. */
export interface LogPageRequest {
  readonly filter: LogFilter;
  /** The lines before this one, newest first — exclusive with {@link after}. */
  readonly before?: string;
  /** The lines after this one, oldest first. */
  readonly after?: string;
  readonly limit: number;
}

/** The most lines one trace brings, as the contract caps it. */
export const TRACE_MAX_ENTRIES = 2_000;

/** The most values of each facet, as the contract caps them. */
const FACET_MAX = { modules: 200, ops: 500 } as const;

/** Where a page starts, once its cursor is read. */
interface Start {
  readonly scan: LogScan;
  /** The cursor was of an earlier run: the page starts at the oldest line held (S-15). */
  readonly reset: boolean;
  /** The cursor the page was asked after, of this run — the one a `gap` is counted from. */
  readonly after: number | null;
  /** Whether the page was asked with a cursor at all. */
  readonly anchored: boolean;
}

/** The lines a scan found, and whether it reached the end of the buffer. */
interface Found {
  readonly entries: readonly LogEntry[];
  readonly exhausted: boolean;
}

/**
 * The query of the backend's log (plan 18, B-13): the page, the facets and the trace of a `traceId`
 * — only for the operator, every line through the redaction of {@link LogReading}.
 */
export class QueryLogsUseCase {
  constructor(private readonly reading: LogReading) {}

  /**
   * One page, oldest first: the newest lines with no cursor; those after `after`, or before
   * `before`, with one.
   *
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   * @throws {LogCursorInvalidError} a cursor that does not decode, or one of this run that names a
   *   line it never wrote (S-16)
   */
  page(caller: UserId, request: LogPageRequest): DiagnosticsLogPagePayload {
    this.reading.requireOperator(caller);
    const stats = this.reading.store.stats();
    const lastCursor = stats.lastSeq === 0 ? null : this.reading.cursorOf(stats.lastSeq);

    if (!stats.enabled) {
      return { entries: [], nextCursor: null, prevCursor: null, lastCursor, disabled: true };
    }

    const start = this.startOf(request, stats.lastSeq);
    const found = this.collect(compile(request.filter), start.scan, request.limit);
    const gap = start.after === null ? 0 : this.reading.store.lostAfter(start.after);

    return {
      entries: found.entries,
      ...this.cursorsOf(found, start),
      lastCursor,
      ...(gap > 0 ? { gap } : {}),
      ...(start.reset ? { reset: true } : {}),
    };
  }

  /**
   * How many of the lines matching the filter carry each module, operation and level — the values
   * through the same redaction as the lines.
   *
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   */
  facets(caller: UserId, filter: LogFilter): DiagnosticsLogFacetsPayload {
    this.reading.requireOperator(caller);
    const compiled = compile(filter);
    const modules = new Map<string, number>();
    const ops = new Map<string, number>();
    const levels = new Map<string, number>(LOG_LEVELS.map((level) => [level, 0]));

    for (const line of this.reading.store.scan({ direction: 'forward', from: 0 })) {
      if (this.reading.matches(compiled, line)) {
        count(modules, line.head.module);
        count(ops, line.head.op);
        count(levels, line.head.level);
      }
    }

    return {
      modules: ranked(modules, FACET_MAX.modules),
      ops: ranked(ops, FACET_MAX.ops),
      levels: LOG_LEVELS.map((level) => ({ value: level, count: levels.get(level) ?? 0 })),
    };
  }

  /**
   * Every line of a `traceId`, in order, with its edges of I/O paired (S-39). One that is not — or
   * no longer — held is an empty chain, never a `404` (S-40).
   *
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   */
  trace(caller: UserId, traceId: string): DiagnosticsLogTracePayload {
    this.reading.requireOperator(caller);
    const found = this.collect(
      compile({ traceId }),
      { direction: 'forward', from: 0 },
      TRACE_MAX_ENTRIES,
    );
    const { entries } = found;

    return {
      traceId,
      entries,
      pairs: pairIoEdges(entries).map((pair) => ({
        op: pair.op,
        startCursor: entries[pair.start]?.cursor ?? '',
        endCursor: pair.end === null ? null : (entries[pair.end]?.cursor ?? null),
        ...(pair.durationMs === undefined ? {} : { durationMs: pair.durationMs }),
        pending: pair.end === null,
      })),
    };
  }

  private startOf(request: LogPageRequest, lastSeq: number): Start {
    const asked = request.after ?? request.before;

    if (asked === undefined) {
      return {
        scan: { direction: 'backward', from: Infinity },
        reset: false,
        after: null,
        anchored: false,
      };
    }

    const cursor = LogCursor.parse(asked);

    if (!cursor.isOf(this.reading.store.epoch)) {
      return { scan: { direction: 'forward', from: 0 }, reset: true, after: null, anchored: true };
    }

    // A line of this run that was never written is a forged cursor, not a page past the end.
    if (cursor.seq > lastSeq) {
      throw new LogCursorInvalidError();
    }

    return request.after === undefined
      ? {
          scan: { direction: 'backward', from: cursor.seq },
          reset: false,
          after: null,
          anchored: true,
        }
      : {
          scan: { direction: 'forward', from: cursor.seq },
          reset: false,
          after: cursor.seq,
          anchored: true,
        };
  }

  /** Up to `limit` matching lines, oldest first, and whether the scan reached its end. */
  private collect(compiled: CompiledFilter, scan: LogScan, limit: number): Found {
    const entries: LogEntry[] = [];
    let exhausted = true;

    for (const line of this.reading.store.scan(scan)) {
      if (entries.length === limit) {
        exhausted = false;
        break;
      }

      pushMatch(entries, this.reading.match(compiled, line));
    }

    return { entries: scan.direction === 'backward' ? entries.reverse() : entries, exhausted };
  }

  /**
   * Where the pages beside this one start: `null` towards the end the scan reached — the newest for
   * a page with no cursor, the oldest held for one that walked back to it.
   */
  private cursorsOf(
    found: Found,
    start: Start,
  ): Pick<DiagnosticsLogPagePayload, 'nextCursor' | 'prevCursor'> {
    const first = found.entries.at(0)?.cursor ?? null;
    const last = found.entries.at(-1)?.cursor ?? null;

    if (start.scan.direction === 'forward') {
      return { nextCursor: found.exhausted ? null : last, prevCursor: start.reset ? null : first };
    }

    return { nextCursor: start.anchored ? last : null, prevCursor: found.exhausted ? null : first };
  }
}

function pushMatch(entries: LogEntry[], entry: LogEntry | null): void {
  if (entry !== null) {
    entries.push(entry);
  }
}

function count(counts: Map<string, number>, value: string | undefined): void {
  if (value !== undefined) {
    const served = redactText(value);
    counts.set(served, (counts.get(served) ?? 0) + 1);
  }
}

/** The values, most frequent first, then by name — at most `max`. */
function ranked(counts: ReadonlyMap<string, number>, max: number): LogFacet[] {
  return [...counts.entries()]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b))
    .slice(0, max)
    .map(([value, total]) => ({ value, count: total }));
}
