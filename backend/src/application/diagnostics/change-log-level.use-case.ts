import type { LogLevelState } from '@remote-claude/contracts';

import type { UserId } from '@domain/auth';
import { LogTrailUnavailableError } from '@domain/diagnostics';
import type { LogLevel } from '@domain/diagnostics';
import type { Clock } from '@domain/shared';
import type { LogReading } from './log-reading';
import type { LogLevelControl } from './ports/log-level-control.port';
import type { LogTrail } from './ports/log-trail.port';

/** Who changed the level last, and since when it differs from the configured one. */
interface Elevation {
  readonly since: Date;
  readonly by: string;
}

/** What the trail says the change was of — the backend's own log has no other subject. */
const SUBJECT = 'backend';

/**
 * The backend's level in execution (plan 18, B-15, D-06): **with no deadline** — a raised level
 * stays until an operator puts it back or the process restarts.
 *
 * Never persisted: the state lives in this object, and the process is born at `LOG_LEVEL` (S-57).
 * Every effective change and every return is written to the trail **before** it happens — without
 * the trail, the level does not change (`503`) — and a change to the level it already is writes
 * nothing (S-55). Changes run one after the other, so the last to arrive wins and the trail's "from"
 * is always the level it actually left (S-56).
 */
export class ChangeLogLevelUseCase {
  private elevation: Elevation | null = null;
  private work: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly reading: LogReading,
    private readonly control: LogLevelControl,
    private readonly trail: LogTrail,
    private readonly clock: Clock,
  ) {}

  /** The level now — what the operator's indicator and the health read. */
  state(): LogLevelState {
    return {
      current: this.control.current(),
      configured: this.control.configured,
      elevatedSince: this.elevation?.since.toISOString() ?? null,
      changedBy: this.elevation?.by ?? null,
    };
  }

  /** @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator */
  read(caller: UserId): LogLevelState {
    this.reading.requireOperator(caller);
    return this.state();
  }

  /**
   * Puts the backend at `level`.
   *
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   * @throws {LogTrailUnavailableError} the trail did not record it — and the level did not change
   */
  change(caller: UserId, level: LogLevel): Promise<LogLevelState> {
    this.reading.requireOperator(caller);
    return this.serially(() => this.apply(caller, level));
  }

  /**
   * Back to `LOG_LEVEL`; already there, nothing is written.
   *
   * @throws {import('@domain/diagnostics').OperatorRequiredError} the caller is not an operator
   * @throws {LogTrailUnavailableError} the trail did not record it — and the level did not change
   */
  revert(caller: UserId): Promise<LogLevelState> {
    return this.change(caller, this.control.configured);
  }

  private serially(step: () => Promise<LogLevelState>): Promise<LogLevelState> {
    const next = this.work.then(step);
    this.work = next.catch(() => undefined);
    return next;
  }

  private async apply(caller: UserId, level: LogLevel): Promise<LogLevelState> {
    const from = this.control.current();

    if (from === level) {
      return this.state();
    }

    const at = this.clock.now();
    await this.record(caller, from, level, at);
    this.control.set(level);
    this.elevation =
      level === this.control.configured
        ? null
        : { since: this.elevation?.since ?? at, by: caller.value };

    return this.state();
  }

  private async record(caller: UserId, from: LogLevel, to: LogLevel, at: Date): Promise<void> {
    try {
      await this.trail.execute({
        userId: caller,
        kind: 'diagnostics.logLevelChanged',
        subjectId: SUBJECT,
        subjectLabel: SUBJECT,
        details: { from, to },
        at,
      });
    } catch (error) {
      throw new LogTrailUnavailableError(error);
    }
  }
}
