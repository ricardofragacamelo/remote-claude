import type {
  DiagnosticsCapabilitiesPayload,
  DiagnosticsLogFacetsPayload,
  DiagnosticsLogPagePayload,
  DiagnosticsLogTracePayload,
  LogEntry,
  LogFacet,
  LogFilter,
  LogLevelState,
} from '@remote-claude/contracts';

export type { LogEntry, LogFacet, LogFilter, LogLevelState };

/** Whether the caller operates this installation, and — for an operator — the level and the buffer. */
export type LogCapabilities = DiagnosticsCapabilitiesPayload;

/** One page of the backend's log, oldest first. */
export type LogPage = DiagnosticsLogPagePayload;

/** The modules, operations and levels of the lines a filter matches, with a count each. */
export type LogFacets = DiagnosticsLogFacetsPayload;

/** Every line the buffer holds of one `traceId`, and the edges of I/O matched. */
export type LogTrace = DiagnosticsLogTracePayload;

/** Why a live follow stopped being able to go on from where it was. */
export type LogResetReason = 'restarted' | 'disabled';

/** One lot of lines that arrived while following — already through the redaction. */
export interface LogBatch {
  readonly entries: readonly LogEntry[];

  /** Where the subscription is now — what a follow starts after, the next time. */
  readonly lastCursor: string;

  /** Lines that matched and were never sent — evicted, or the connection did not drain. */
  readonly gap: number;
}

/** A row of the list: a line of the log, or a divider the follow drew between them. */
export type LogRow =
  | { readonly kind: 'entry'; readonly key: string; readonly entry: LogEntry }
  | { readonly kind: 'gap'; readonly key: string; readonly count: number; readonly at: string }
  | {
      readonly kind: 'reset';
      readonly key: string;
      readonly reason: LogResetReason;
      readonly at: string;
    };

/** How the time of a line is written. */
export type TimeMode = 'local' | 'utc' | 'relative';
