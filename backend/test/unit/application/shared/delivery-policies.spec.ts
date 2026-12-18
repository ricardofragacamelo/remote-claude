import { describe, expect, it } from 'vitest';

import { DELIVERY_RETRY, IntervalThrottle, retryDelayMs } from '@application/shared';
import { PUSH_RETRY } from '@application/notification';

/** The policies every outgoing delivery shares (plan 37, B-05) — extracted from the push. */
describe('the shared retry policy and interval throttle', () => {
  it('is the push policy, unchanged — S-17', () => {
    expect(PUSH_RETRY).toBe(DELIVERY_RETRY);
    expect(DELIVERY_RETRY).toEqual({
      attempts: 3,
      baseDelayMs: 1_000,
      factor: 4,
      jitterRatio: 0.2,
    });
    expect(retryDelayMs(DELIVERY_RETRY, 1, null, () => 0.5)).toBe(1_000);
    expect(retryDelayMs(DELIVERY_RETRY, 2, null, () => 0.5)).toBe(4_000);
    expect(retryDelayMs(DELIVERY_RETRY, 1, 2_500, () => 0.5)).toBe(2_500);
  });

  it('lets one action per key through each interval, and says how long to wait', () => {
    const throttle = new IntervalThrottle(
      30_000,
      (seconds) => new Error(`wait ${String(seconds)}`),
    );
    const at = new Date('2026-12-18T10:00:00.000Z');
    throttle.take('a', at);
    throttle.take('b', at);

    expect(() => {
      throttle.take('a', new Date(at.getTime() + 29_001));
    }).toThrow('wait 1');
    throttle.take('a', new Date(at.getTime() + 30_000));
  });
});
