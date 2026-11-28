import type { LogHead, LogRecord } from '@domain/diagnostics';

/** One line held by the buffer, as a reader meets it. */
export interface HeldLogLine {
  /** Its place in this run of the backend — what a cursor names. */
  readonly seq: number;
  /** What a filter reads without decoding the line. */
  readonly head: LogHead;
  /** The line is the live follow's own echo (plan 18, R-02). */
  readonly echo: boolean;
  /** The whole line, decoded now — as written, before any redaction of the read. */
  decode(): LogRecord;
}

/** Which way a scan walks, and from where. */
export interface LogScan {
  /**
   * `forward` walks the lines after `from`, oldest first; `backward` the lines before it, newest
   * first. Either way, `from` itself is never one of them.
   */
  readonly direction: 'forward' | 'backward';
  /** A sequence; `0` before the oldest, `Infinity` after the newest. */
  readonly from: number;
}

/** What the buffer holds now (plan 18, D-10). */
export interface LogBufferStats {
  /** `false` when the ceiling is `0`: nothing is kept. */
  readonly enabled: boolean;
  readonly bytes: number;
  readonly lines: number;
  /** When the oldest line held was written — `null` while none is. */
  readonly oldestAt: Date | null;
  /** When this run of the backend started, which is when the buffer did. */
  readonly startedAt: Date;
  /** Lines that left for lack of room since it started. */
  readonly evicted: number;
  /** The newest sequence handed out — `0` before the first line. */
  readonly lastSeq: number;
}

/**
 * The in-memory buffer of the backend's own log (plan 18, B-09, D-03).
 *
 * Fed by the tee of the logger's destination with exactly the line written to stdout, and read by
 * the use cases of `diagnostics` — which filter, redact and page. The buffer only keeps and walks:
 * the redaction of the read is not its business, and a buffer that served lines on its own would be
 * a way round it.
 */
export interface LogStore {
  /** The run of the backend this buffer belongs to — what tells a cursor of an earlier run. */
  readonly epoch: string;

  /**
   * Keeps one line. Synchronous, with no I/O, of constant cost: it is on the path of every line the
   * backend writes (R-03). May throw — the tee counts it, and the logger never sees it.
   */
  append(text: string): void;

  /**
   * The lines held, one at a time, from where the scan says. Safe while lines arrive: each step
   * looks again, so a line that left meanwhile is skipped and one that arrived is reached.
   */
  scan(scan: LogScan): Iterable<HeldLogLine>;

  /**
   * How many lines after `seq` left the buffer before anybody read them — what a page or a batch
   * reports as `gap`.
   */
  lostAfter(seq: number): number;

  stats(): LogBufferStats;
}

/** DI token of the buffer. */
export const LOG_STORE = Symbol('LogStore');
