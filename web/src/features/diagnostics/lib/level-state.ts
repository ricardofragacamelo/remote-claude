import type { LogCapabilities, LogLevelState } from '../types/logs';

/**
 * The backend's level when the person operates and it is above `LOG_LEVEL` — what the operator's
 * indicator shows (plan 18, D-06, S-134) —, `null` otherwise: for somebody who does not operate there
 * is no level to know.
 */
export function elevatedLevel(capabilities: LogCapabilities | undefined): LogLevelState | null {
  const state = capabilities?.operator === true ? capabilities.logLevel : undefined;

  return state !== undefined && state.elevatedSince !== null ? state : null;
}
