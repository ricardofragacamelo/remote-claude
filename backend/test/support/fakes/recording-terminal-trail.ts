import { TerminalTrail } from '@application/terminal';
import type { TerminalTrailReporter, TerminalTrailWriter } from '@application/terminal';
import type { RecordAuditEventCommand } from '@application/audit';
import type { Clock } from '@domain/shared';

/** A trail writer that keeps what it was asked to write, and can be made to fail. */
export class RecordingTrailWriter implements TerminalTrailWriter {
  readonly written: RecordAuditEventCommand[] = [];
  private failure: Error | null = null;

  async execute(command: RecordAuditEventCommand): Promise<string> {
    if (this.failure !== null) {
      throw this.failure;
    }
    this.written.push(command);
    return Promise.resolve(`event-${String(this.written.length)}`);
  }

  /** Every write from now on rejects with `error` — the trail is down. */
  failWith(error: Error): void {
    this.failure = error;
  }

  kinds(): string[] {
    return this.written.map((command) => command.kind);
  }
}

/** A reporter that keeps the failures it was told about. */
export class RecordingTrailReporter implements TerminalTrailReporter {
  readonly failures: { error: unknown; terminalId: string }[] = [];

  closeFailed(error: unknown, terminalId: string): void {
    this.failures.push({ error, terminalId });
  }
}

/** A `TerminalTrail` over the two recorders above. */
export function aRecordingTrail(clock: Clock): {
  trail: TerminalTrail;
  writer: RecordingTrailWriter;
  reporter: RecordingTrailReporter;
} {
  const writer = new RecordingTrailWriter();
  const reporter = new RecordingTrailReporter();
  return { trail: new TerminalTrail(writer, reporter, clock), writer, reporter };
}

/** The connection a test's terminal is opened from. */
export const A_CONNECTION = {
  connectionId: 'conn-1',
  clientKind: 'web',
  address: '127.0.0.1',
} as const;
