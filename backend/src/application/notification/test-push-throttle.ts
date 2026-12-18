import { IntervalThrottle } from '@application/shared';
import { TestPushRateLimitedError } from '@domain/notification';

/** One test notification per device every thirty seconds (plan 17, D-06). */
export const TEST_PUSH_INTERVAL_MS = 30_000;

/**
 * The per-device limit on test notifications — the shared {@link IntervalThrottle}, refusing with
 * `scope: 'testPush'`.
 *
 * A slot is taken only right before the provider is reached — a refusal for the device's state
 * (`409`) costs no slot — and two requests for the same device arriving together cannot both find it
 * free, so exactly one is sent and the other is `429` (S-56). At the interval exactly, it passes
 * (S-55).
 */
export class TestPushThrottle extends IntervalThrottle {
  constructor(intervalMs: number = TEST_PUSH_INTERVAL_MS) {
    super(intervalMs, (retryAfterSeconds) => new TestPushRateLimitedError(retryAfterSeconds));
  }
}
