import { describe, expect, it } from 'vitest';

import { DomainError } from '@domain/shared';
import {
  DEVICE_UNREACHABLE_REASONS,
  DeviceNotReachableError,
  PUSH_PROVIDER_FAILURES,
  PushProviderFailedError,
} from '@domain/notification';

/** Plan 17, B-04: the two refusals of a test notification, before the use case that raises them. */
describe('the refusals of a test notification', () => {
  it('names exactly the four reasons a device cannot be reached', () => {
    expect([...DEVICE_UNREACHABLE_REASONS]).toEqual([
      'notApproved',
      'noPushToken',
      'tokenRejected',
      'appTooOld',
    ]);
  });

  it.each(DEVICE_UNREACHABLE_REASONS)(
    'carries %s as the reason of an unreachable device',
    (reason) => {
      const error = new DeviceNotReachableError(reason);

      expect(error).toBeInstanceOf(DomainError);
      expect(error.code).toBe('DEVICE_NOT_REACHABLE');
      expect(error.messageKey).toBe('devices.error.notReachable');
      expect(error.params).toEqual({ reason });
      expect(error.reason).toBe(reason);
      expect(error.name).toBe('DeviceNotReachableError');
      expect(error.message).toContain(reason);
    },
  );

  it('names exactly the two things a provider does with a message it does not deliver', () => {
    expect([...PUSH_PROVIDER_FAILURES]).toEqual(['failed', 'rejected']);
  });

  it.each(PUSH_PROVIDER_FAILURES)('carries %s as what the provider did', (delivery) => {
    const error = new PushProviderFailedError(delivery);

    expect(error).toBeInstanceOf(DomainError);
    expect(error.code).toBe('PUSH_PROVIDER_FAILED');
    expect(error.messageKey).toBe('devices.error.pushProviderFailed');
    expect(error.params).toEqual({ delivery });
    expect(error.delivery).toBe(delivery);
    expect(error.name).toBe('PushProviderFailedError');
  });

  // Nothing of the message — no title, no body, no token — rides on the error.
  it('carries only the enum, never a token or a message body', () => {
    expect(Object.keys(new DeviceNotReachableError('tokenRejected').params)).toEqual(['reason']);
    expect(Object.keys(new PushProviderFailedError('rejected').params)).toEqual(['delivery']);
  });
});
