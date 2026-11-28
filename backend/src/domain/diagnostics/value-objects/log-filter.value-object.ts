import { levelRank } from './log-level.value-object';
import type { LogLevel } from './log-level.value-object';
import type { LogHead } from './log-record.value-object';

/**
 * Which lines of the backend's log a reader wants (plan 18, B-08) — the `LogFilter` of the
 * contract, already validated. Every field narrows; an absent one does not.
 */
export interface LogFilter {
  /** The lowest level kept. */
  readonly level?: LogLevel;
  /** Exactly these levels. With {@link level} too, a line has to pass both. */
  readonly levels?: readonly LogLevel[];
  readonly module?: string;
  /** An operation, or a prefix of one ending in `.`. */
  readonly op?: string;
  readonly traceId?: string;
  readonly sessionId?: string;
  readonly userId?: string;
  /** Literal terms, case-insensitive; one starting with `!` excludes (D-05). */
  readonly q?: string;
  /** Included. */
  readonly from?: Date;
  /** Excluded. */
  readonly to?: Date;
}

/** The terms of a search, lower-cased: every one of `include` and none of `exclude`. */
export interface SearchTerms {
  readonly include: readonly string[];
  readonly exclude: readonly string[];
}

/**
 * The terms of `q` — literal, never a pattern: `.*` finds the text `.*` (D-05, S-50). A regular
 * expression of the reader's, run on the event loop that runs the sessions, would be a denial of
 * service waiting for its pattern.
 */
export function searchTerms(q: string | undefined): SearchTerms {
  const words = (q ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '' && word !== '!');

  return {
    include: words.filter((word) => !word.startsWith('!')),
    exclude: words.filter((word) => word.startsWith('!')).map((word) => word.slice(1)),
  };
}

/** Whether there is any term to look for — when there is none, a line is never decoded for it. */
export function hasTerms(terms: SearchTerms): boolean {
  return terms.include.length > 0 || terms.exclude.length > 0;
}

/** Whether a text, already lower-cased, has every term to include and none to exclude. */
export function matchesTerms(terms: SearchTerms, lowered: string): boolean {
  return (
    terms.include.every((term) => lowered.includes(term)) &&
    !terms.exclude.some((term) => lowered.includes(term))
  );
}

/** One test of the head of a line; `true` when the filter does not ask it. */
type HeadTest = (filter: LogFilter, head: LogHead) => boolean;

const HEAD_TESTS: readonly HeadTest[] = [
  (filter, head) => filter.level === undefined || levelRank(head.level) >= levelRank(filter.level),
  (filter, head) => filter.levels === undefined || filter.levels.includes(head.level),
  (filter, head) => filter.module === undefined || head.module === filter.module,
  (filter, head) => filter.op === undefined || opMatches(filter.op, head.op),
  (filter, head) => filter.traceId === undefined || head.traceId === filter.traceId,
  (filter, head) => filter.sessionId === undefined || head.sessionId === filter.sessionId,
  (filter, head) => filter.userId === undefined || head.userId === filter.userId,
  (filter, head) => filter.from === undefined || head.timeMs >= filter.from.getTime(),
  (filter, head) => filter.to === undefined || head.timeMs < filter.to.getTime(),
];

/**
 * Whether the head of a line passes every structured part of the filter — everything but the terms,
 * which are read on the line as it would be served (redacted), never on the line as it was written.
 */
export function matchesHead(filter: LogFilter, head: LogHead): boolean {
  return HEAD_TESTS.every((test) => test(filter, head));
}

/** `engine.` is every operation of the engine's edge; anything else is one operation, exactly. */
function opMatches(wanted: string, op: string | undefined): boolean {
  if (op === undefined) {
    return false;
  }

  return wanted.endsWith('.') ? op.startsWith(wanted) : op === wanted;
}
