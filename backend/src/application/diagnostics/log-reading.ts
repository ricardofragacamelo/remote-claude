import type { LogEntry } from '@remote-claude/contracts';

import type { UserId } from '@domain/auth';
import {
  hasTerms,
  LogCursor,
  matchesHead,
  matchesTerms,
  OperatorRequiredError,
  redactLogRecord,
  searchTerms,
} from '@domain/diagnostics';
import type { LogFilter, RedactedLogRecord, SearchTerms } from '@domain/diagnostics';
import type { HeldLogLine, LogStore } from './ports/log-store.port';
import type { OperatorPolicy } from './ports/operator-policy.port';

/** A filter, with its terms read once. */
export interface CompiledFilter {
  readonly filter: LogFilter;
  readonly terms: SearchTerms;
}

/** Reads the terms of a filter once, for every line it is matched against. */
export function compile(filter: LogFilter): CompiledFilter {
  return { filter, terms: searchTerms(filter.q) };
}

/**
 * What every read of the log shares (plan 18, B-13): **only the operator reads**, and every line
 * leaves through the redaction — the page, the facets, the trace, the export and the live follow
 * all serve a line through {@link entryOf}, and none has another way to.
 */
export class LogReading {
  constructor(
    readonly store: LogStore,
    private readonly operators: OperatorPolicy,
  ) {}

  /**
   * @throws {OperatorRequiredError} the caller is not an operator of this installation (S-08, S-35)
   */
  requireOperator(caller: UserId): void {
    if (!this.operators.isOperator(caller)) {
      throw new OperatorRequiredError();
    }
  }

  /** The cursor of line `seq` of this run. */
  cursorOf(seq: number): string {
    return LogCursor.of(this.store.epoch, seq).toString();
  }

  /** The line as it may leave the machine. */
  entryOf(line: HeldLogLine): LogEntry {
    return toLogEntry(this.cursorOf(line.seq), redactLogRecord(line.decode()));
  }

  /**
   * The line, served, when it matches — `null` when it does not.
   *
   * The structured part is read on the head; the terms on the line **as it would be served**: a
   * search for the text the redaction removed finds nothing, or the search would be a way to learn
   * it a character at a time.
   */
  match(compiled: CompiledFilter, line: HeldLogLine): LogEntry | null {
    if (!matchesHead(compiled.filter, line.head)) {
      return null;
    }

    const entry = this.entryOf(line);
    return !hasTerms(compiled.terms) || matchesTerms(compiled.terms, searchableText(entry))
      ? entry
      : null;
  }

  /**
   * Whether the line matches — decoding it only when the filter has terms to look for, which is
   * what keeps the facets of a whole buffer cheap.
   */
  matches(compiled: CompiledFilter, line: HeldLogLine): boolean {
    if (!matchesHead(compiled.filter, line.head)) {
      return false;
    }

    return !hasTerms(compiled.terms) || this.match(compiled, line) !== null;
  }
}

/** The text a search looks in: the message, the operation, the module and every field. */
function searchableText(entry: LogEntry): string {
  return [entry.msg, entry.op ?? '', entry.module ?? '', JSON.stringify(entry.fields)]
    .join(' ')
    .toLowerCase();
}

/** A redacted line, in the contract's shape. */
export function toLogEntry(cursor: string, served: RedactedLogRecord): LogEntry {
  const { record } = served;

  return {
    cursor,
    time: record.time,
    level: record.level,
    service: record.service,
    ...(record.module === undefined ? {} : { module: record.module }),
    ...(record.op === undefined ? {} : { op: record.op }),
    msg: record.msg,
    ...(record.traceId === undefined ? {} : { traceId: record.traceId }),
    ...(record.sessionId === undefined ? {} : { sessionId: record.sessionId }),
    ...(record.userId === undefined ? {} : { userId: record.userId }),
    ...(record.durationMs === undefined ? {} : { durationMs: record.durationMs }),
    fields: record.fields,
    redacted: served.redacted,
    truncated: record.truncated,
    unparsed: record.unparsed,
  };
}
