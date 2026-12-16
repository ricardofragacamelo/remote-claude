import type { StoredRun } from './ports/workflow-run.repository';

/**
 * The limit of time or of cost a run was admitted with — `null` when it has none (plan 32, D-84).
 *
 * Read here and nowhere else: a limit that is not there is stored as `null`, and `Number(null)` is
 * zero — a run with no limit would be one past it from its first turn.
 */
export function runLimit(
  run: Pick<StoredRun, 'limits'>,
  limit: 'timeoutMs' | 'maxCostUsd',
): number | null {
  const value = run.limits[limit];
  if (typeof value !== 'number' && typeof value !== 'string') {
    return null;
  }
  const read = Number(value);
  return Number.isFinite(read) ? read : null;
}
