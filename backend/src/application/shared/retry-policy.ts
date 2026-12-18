/**
 * How many times an outgoing delivery is tried, and how far apart — the push's policy
 * ([05 · D-09](../../../../docs/plans/05-hardening-operations/decisions.md)), extracted so the mail
 * and the webhook of plan 37 (B-05) use the **same** one instead of a third formula.
 *
 * Three attempts — the first and two more — one second and then four apart, each jittered by a
 * fifth so the callers of one backend do not all come back to the server on the same beat.
 */
export interface RetryPolicy {
  readonly attempts: number;
  readonly baseDelayMs: number;
  readonly factor: number;
  readonly jitterRatio: number;
}

export const DELIVERY_RETRY: RetryPolicy = {
  attempts: 3,
  baseDelayMs: 1_000,
  factor: 4,
  jitterRatio: 0.2,
};

/**
 * The wait before retry number `retry` (1 for the first one).
 *
 * The server's `Retry-After` rules when it comes: it knows better than a formula how long it needs.
 * Otherwise exponential, jittered around the nominal value.
 *
 * @param random in `[0, 1)`; injected so the jitter is tested with numbers
 */
export function retryDelayMs(
  policy: RetryPolicy,
  retry: number,
  retryAfterMs: number | null,
  random: () => number,
): number {
  if (retryAfterMs !== null) {
    return Math.max(0, retryAfterMs);
  }

  const nominal = policy.baseDelayMs * policy.factor ** (retry - 1);
  const jitter = 1 + policy.jitterRatio * (2 * random() - 1);

  return Math.round(nominal * jitter);
}
