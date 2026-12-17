import type { LogLevelControl } from '@application/diagnostics';
import { isLogLevel } from '@domain/diagnostics';
import type { LogLevel } from '@domain/diagnostics';
import type { Logger } from '@shared/logging/logger';

/**
 * The level of the backend's root logger, changed in execution (plan 18, B-15).
 *
 * Measured before it was written (D-25): with `pino` 10, a child made by `logger.child()` without a
 * level of its own **follows** the root's level when the root changes — the change reaches the
 * loggers derived at boot without a registry of them. Nothing in this backend derives one today; a
 * unit test keeps the measurement, so an upgrade of `pino` that broke it fails the suite rather than
 * an operator's debugging session.
 */
export class PinoLogLevelControl implements LogLevelControl {
  constructor(
    private readonly logger: Logger,
    /** The configuration in force — `LOG_LEVEL` may change on the settings screen (ADR-033). */
    private readonly source: { readonly logLevel: string },
  ) {}

  /** `LOG_LEVEL` as it is now: what the process was born with, or what the screen put since. */
  get configured(): LogLevel {
    return isLogLevel(this.source.logLevel) ? this.source.logLevel : 'info';
  }

  current(): LogLevel {
    const level = this.logger.level;
    return isLogLevel(level) ? level : this.configured;
  }

  set(level: LogLevel): void {
    this.logger.level = level;
  }
}
