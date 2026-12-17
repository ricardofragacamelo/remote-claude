import type { LogLevel } from '@domain/diagnostics';

/**
 * The level of the backend's logger, in execution (plan 18, B-15, D-06).
 *
 * Reaches every line the backend writes — the root logger and whatever was derived from it at boot.
 */
export interface LogLevelControl {
  /** `LOG_LEVEL` in force — what the process was born with, or what the settings screen put since. */
  readonly configured: LogLevel;
  current(): LogLevel;
  set(level: LogLevel): void;
}

/** DI token of the control. */
export const LOG_LEVEL_CONTROL = Symbol('LogLevelControl');
