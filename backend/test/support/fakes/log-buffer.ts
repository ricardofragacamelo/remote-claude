import { LogReading } from '@application/diagnostics';
import type { OperatorPolicy } from '@application/diagnostics';
import { RecordAuditEventUseCase } from '@application/audit';
import { UserId } from '@domain/auth';
import { InMemoryLogStore } from '@adapter/outbound/logging/in-memory-log-store';
import type { LogBufferSettings } from '@adapter/outbound/logging/in-memory-log-store';
import { FixedClock } from './fixed-clock';
import { RecordingAuditEvents } from './recording-audit-events';
import { SequentialIds } from './sequential-ids';

/** The operator of every suite of the logs, and somebody who is not one. */
export const OPERATOR = UserId.create('auth|operator');
export const SOMEBODY = UserId.create('auth|somebody');

/** When the suites' backend started. */
export const LOG_STARTED = new Date('2026-11-28T10:00:00.000Z');

/** Only {@link OPERATOR} operates the installation. */
export const ONE_OPERATOR: OperatorPolicy = {
  configured: true,
  isOperator: (userId) => userId.equals(OPERATOR),
};

/**
 * A buffer of the log, the reading over it, and a hand to write lines into it — the real buffer, in
 * memory, as the platform builds it, with a clock the suite moves.
 */
export class LogBuffer {
  readonly clock = new FixedClock(LOG_STARTED);
  readonly store: InMemoryLogStore;
  readonly reading: LogReading;
  readonly trailEvents = new RecordingAuditEvents();
  readonly trail = new RecordAuditEventUseCase(this.trailEvents, new SequentialIds());
  private written = 0;

  constructor(settings: Partial<LogBufferSettings> = {}, operators: OperatorPolicy = ONE_OPERATOR) {
    this.store = new InMemoryLogStore(
      { maxBytes: 1024 * 1024, reserveBytes: 64 * 1024, maxLineBytes: 16 * 1024, ...settings },
      this.clock,
    );
    this.reading = new LogReading(this.store, operators);
  }

  /** Writes one line as the root logger would, a millisecond after the last; its sequence. */
  write(fields: Readonly<Record<string, unknown>> = {}): number {
    this.written += 1;
    this.store.append(
      `${JSON.stringify({
        level: 'info',
        time: new Date(LOG_STARTED.getTime() + this.written).toISOString(),
        service: 'backend',
        msg: `line ${String(this.written)}`,
        ...fields,
      })}\n`,
    );
    return this.store.stats().lastSeq;
  }

  /** Writes `count` lines with the same fields; the sequence of the last. */
  writeMany(count: number, fields: Readonly<Record<string, unknown>> = {}): number {
    for (let n = 0; n < count; n += 1) {
      this.write(fields);
    }
    return this.store.stats().lastSeq;
  }

  /** The cursor of line `seq` of this run. */
  cursor(seq: number): string {
    return this.reading.cursorOf(seq);
  }
}
