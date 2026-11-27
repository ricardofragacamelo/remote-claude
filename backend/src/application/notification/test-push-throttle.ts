import { TestPushRateLimitedError } from '@domain/notification';

/** One test notification per device every thirty seconds (plan 17, D-06). */
export const TEST_PUSH_INTERVAL_MS = 30_000;

/**
 * The per-device limit on test notifications — in memory, by key.
 *
 * {@link take} checks and takes the slot in one synchronous step, with no `await` between the two:
 * two requests for the same device arriving together cannot both find it free, so exactly one is
 * sent and the other is `429` (S-56). A slot is taken only right before the provider is reached — a
 * refusal for the device's state (`409`) costs no slot.
 *
 * Per process, like the frame limiter of the socket: a second backend would have its own, and the
 * worst that does is let one more test through. Expired slots are dropped as new ones are taken, so
 * the map holds at most the devices tested in the last interval.
 */
export class TestPushThrottle {
  private readonly lastSent = new Map<string, number>();

  constructor(private readonly intervalMs: number = TEST_PUSH_INTERVAL_MS) {}

  /**
   * Takes the slot of `key` at `now`, or refuses.
   *
   * @throws {TestPushRateLimitedError} inside the interval, with the whole seconds left to wait —
   *   at the interval exactly, it passes (S-55)
   */
  take(key: string, now: Date): void {
    const at = now.getTime();
    this.forgetExpired(at);

    const last = this.lastSent.get(key);
    if (last !== undefined && at - last < this.intervalMs) {
      throw new TestPushRateLimitedError(Math.ceil((last + this.intervalMs - at) / 1_000));
    }

    this.lastSent.set(key, at);
  }

  private forgetExpired(at: number): void {
    for (const [key, last] of this.lastSent) {
      if (at - last >= this.intervalMs) {
        this.lastSent.delete(key);
      }
    }
  }
}
