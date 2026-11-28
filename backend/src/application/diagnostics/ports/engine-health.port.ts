import type { EngineHealthReason } from '@domain/diagnostics';
import type { HealthCheck } from './health-check.port';

/** Whether an engine is signed in, as only its extension can tell when `describe()` cannot. */
export type EngineLogin = 'ready' | 'loginRequired' | 'unknown';

/**
 * What one engine's extension adds to the health of the installation (plan 18, B-26, D-17): the
 * "what to do" of the core's neutral reasons in its own words, the login check it already has (plan
 * 13's, for one of them), and the checks only it has. Registered by the composition of the engines; the
 * core never names an engine.
 */
export interface EngineHealthExtension {
  readonly engine: string;
  /** The key of what to do about a neutral reason, for this engine. */
  fixKeyOf(reason: EngineHealthReason): string;
  /** Whether it is signed in, read without spending anything — `unknown` when nothing says. */
  login(): Promise<EngineLogin>;
  readonly checks: readonly HealthCheck[];
}

/** DI token of the extensions, as a list. */
export const ENGINE_HEALTH_EXTENSIONS = Symbol('EngineHealthExtensions');
