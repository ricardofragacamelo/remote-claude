import { useClock } from './useClock';

/**
 * How many seconds are left before the server takes the action again — `0` when it would now. The
 * clock was read before the answer came: capped, it never says more than the server asked.
 */
export function useCooldown(readyAt: number | null, wait: number): number {
  const now = useClock(readyAt !== null);
  return readyAt === null ? 0 : Math.max(0, Math.min(wait, Math.ceil((readyAt - now) / 1_000)));
}
