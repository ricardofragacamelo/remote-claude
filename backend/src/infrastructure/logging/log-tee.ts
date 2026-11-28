import type { DestinationStream } from 'pino';

import type { LogStore } from '@application/diagnostics';

/** Where the lines of the backend go first — stdout, in the product. */
export const LOG_OUTPUT = Symbol('LogOutput');

/**
 * The destination of the root logger (plan 18, B-10): **stdout, as before**, and the buffer the
 * product reads the log back from, which receives the very same serialised line — already with the
 * logger's redaction by name and the 8 KB cut of every payload.
 *
 * The buffer never changes, delays or brings down the stdout: the line goes out first, and whatever
 * the buffer throws is swallowed **and counted** — the health shows the count (S-24). It is the one
 * `catch` of the backend that neither logs nor rethrows, on purpose: logging there would be logging
 * the failure of the log, into the log that just failed.
 *
 * There is no loop: the buffer writes no line of its own, and reading it back never writes the lines
 * it read (R-02).
 */
export class LogTee implements DestinationStream {
  private failed = 0;

  constructor(
    private readonly output: DestinationStream,
    private readonly store: LogStore,
  ) {}

  /** How many lines the buffer refused since the process started. */
  get failures(): number {
    return this.failed;
  }

  write(line: string): void {
    this.output.write(line);

    try {
      this.store.append(line);
    } catch {
      this.failed += 1;
    }
  }
}
