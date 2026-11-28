import type { EngineHealthReason, HealthReasonText } from '@domain/diagnostics';

/**
 * What to do when the core's item of this engine is not well (plan 18, B-06, D-17): the core says
 * that the agent is not installed or not signed in, neutrally, from the engine port's `describe()`;
 * how to install this one CLI, or sign in to it, is the extension's text, and goes along as the
 * item's `fixKey`.
 */
export const CLAUDE_HEALTH_FIXES = {
  HEALTH_AGENT_NOT_INSTALLED: { fixKey: 'engines.claude.health.fixInstall' },
  HEALTH_AGENT_NOT_AUTHENTICATED: { fixKey: 'engines.claude.health.fixLogin' },
} as const satisfies Readonly<
  Record<EngineHealthReason, Required<Pick<HealthReasonText, 'fixKey'>>>
>;

/** The key of what to do about `reason`, for this engine. */
export function claudeHealthFixKey(reason: EngineHealthReason): string {
  return CLAUDE_HEALTH_FIXES[reason].fixKey;
}
