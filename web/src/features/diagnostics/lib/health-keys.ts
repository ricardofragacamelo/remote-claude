import { logsKeys } from './logs-keys';

/** Where the health screen keeps its answers in the query cache. */
export const healthKeys = {
  report: () => [...logsKeys.all, 'health'] as const,
};

/** How often the screen checks again on its own, while it is on screen (D-16). */
export const HEALTH_REFRESH_MS = 60_000;

/** The first wait before asking a backend that does not answer again, and the longest. */
export const HEALTH_RETRY_MIN_MS = 2_000;
export const HEALTH_RETRY_MAX_MS = 60_000;

/** How long to wait before the attempt after `failures` failed ones: doubling, up to the ceiling. */
export function healthRetryDelay(failures: number): number {
  return Math.min(HEALTH_RETRY_MAX_MS, HEALTH_RETRY_MIN_MS * 2 ** Math.max(0, failures - 1));
}

/** A failure that means the backend did not answer — as opposed to one it answered with. */
export function isUnreachable(code: string): boolean {
  return (
    code === 'NETWORK_UNREACHABLE' || code === 'SERVICE_UNAVAILABLE' || code === 'INTERNAL_ERROR'
  );
}
