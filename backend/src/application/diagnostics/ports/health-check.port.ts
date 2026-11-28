import type { HealthCategory, HealthOutcome } from '@domain/diagnostics';

/** How long a check of the core may take before it is a `timeout` (D-16). */
export const HEALTH_CHECK_TIMEOUT_MS = 3_000;

/** How long an engine's check may take — the one of a CLI opens a process (D-16). */
export const ENGINE_HEALTH_CHECK_TIMEOUT_MS = 10_000;

/** Which engine an item is of, as `GET /engines` names it. */
export interface EngineLabel {
  readonly id: string;
  readonly displayName: string;
}

/**
 * One check of the health of the installation (plan 18, B-24, D-15) — the port the core, the plans
 * 07, 12 and 13 and every engine extension register theirs through, never by import.
 *
 * `run()` says what it found; it may throw, or never answer — the executor turns the first into a
 * `fail` and the second into a `timeout`, and the report goes out either way.
 */
export interface HealthCheck {
  /** Stable — what "check only this one" names. */
  readonly id: string;
  readonly category: HealthCategory;
  readonly timeoutMs: number;
  /** For an item of the `engine` category: which engine. */
  readonly engine?: EngineLabel | undefined;
  /**
   * Whether the module behind it is on at this installation — absent, it always is. A check of a
   * module that is off is not in the report at all (S-105).
   */
  available?(): boolean;
  run(): Promise<HealthOutcome>;
}

/** DI token of every check of the installation, as a list. */
export const HEALTH_CHECKS = Symbol('HealthChecks');
