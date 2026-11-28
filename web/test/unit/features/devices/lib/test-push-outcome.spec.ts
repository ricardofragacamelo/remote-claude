import { describe, expect, it } from 'vitest';

import {
  TEST_PUSH_INTERVAL_SECONDS,
  cooldownOf,
  outcomeKeys,
  testPushFailureOf,
} from '@/features/devices/lib/test-push-outcome';
import { anError } from '../../../../support/devices';

describe('testPushFailureOf — plan 17, B-21, S-98', () => {
  it.each(['notApproved', 'noPushToken', 'tokenRejected', 'appTooOld'] as const)(
    'reads the 409 reason %s',
    (reason) => {
      expect(
        testPushFailureOf(
          anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', { reason }),
        ),
      ).toEqual({ kind: 'notReachable', reason });
    },
  );

  it('reads a 409 with a reason it does not know as unknown', () => {
    expect(
      testPushFailureOf(anError('DEVICE_NOT_REACHABLE', 'devices.error.notReachable', {})),
    ).toEqual({ kind: 'notReachable', reason: 'unknown' });
  });

  it('reads the 502, the 503 and the 429 by their codes', () => {
    expect(testPushFailureOf(anError('PUSH_PROVIDER_FAILED', 'x'))).toEqual({
      kind: 'providerFailed',
    });
    expect(testPushFailureOf(anError('SERVICE_UNAVAILABLE', 'x'))).toEqual({
      kind: 'notConfigured',
    });
    expect(testPushFailureOf(anError('RATE_LIMITED', 'x', { retryAfterSeconds: 12.2 }))).toEqual({
      kind: 'rateLimited',
      retryAfterSeconds: 13,
    });
  });

  it.each([undefined, 0, -3, '12'])('waits the interval when the 429 says %o', (seconds) => {
    expect(testPushFailureOf(anError('RATE_LIMITED', 'x', { retryAfterSeconds: seconds }))).toEqual(
      { kind: 'rateLimited', retryAfterSeconds: TEST_PUSH_INTERVAL_SECONDS },
    );
  });

  it('keeps any other failure as it came', () => {
    const error = anError('NOT_FOUND', 'common.error.notFound');

    expect(testPushFailureOf(error)).toEqual({ kind: 'error', error });
  });
});

describe('cooldownOf — S-99', () => {
  it('waits after what spent the slot, and not after a refusal before the send', () => {
    expect(cooldownOf({ kind: 'delivered' })).toBe(30);
    expect(cooldownOf({ kind: 'providerFailed' })).toBe(30);
    expect(cooldownOf({ kind: 'rateLimited', retryAfterSeconds: 7 })).toBe(7);
    expect(cooldownOf({ kind: 'notReachable', reason: 'noPushToken' })).toBe(0);
    expect(cooldownOf({ kind: 'notConfigured' })).toBe(0);
  });
});

describe('outcomeKeys', () => {
  it('has a cause and a next step for every outcome but a raw error', () => {
    expect(outcomeKeys({ kind: 'delivered' })).toEqual({
      cause: 'devices.test.deliveredCause',
      next: 'devices.test.deliveredNext',
    });
    expect(outcomeKeys({ kind: 'notReachable', reason: 'unknown' })?.next).toBe(
      'devices.test.unknownNext',
    );
    expect(outcomeKeys({ kind: 'rateLimited', retryAfterSeconds: 1 })?.cause).toBe(
      'devices.test.rateLimitedCause',
    );
    expect(outcomeKeys({ kind: 'error', error: anError('X', 'y') })).toBeNull();
  });
});
