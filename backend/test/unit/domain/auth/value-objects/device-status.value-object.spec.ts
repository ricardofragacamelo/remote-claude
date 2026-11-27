import { describe, expect, it } from 'vitest';

import {
  DEVICE_NOTIFICATION_PERMISSIONS,
  DEVICE_PLATFORMS,
  DEVICE_STATUSES,
  isDeviceNotificationPermission,
  isDevicePlatform,
  isDeviceStatus,
} from '@domain/auth';

describe('device status and platform', () => {
  it.each(DEVICE_STATUSES)('recognises %s as a status', (status) => {
    expect(isDeviceStatus(status)).toBe(true);
  });

  it.each(['', 'expired', 'PENDING'])('refuses %s as a status', (raw) => {
    expect(isDeviceStatus(raw)).toBe(false);
  });

  it.each(DEVICE_PLATFORMS)('recognises %s as a platform', (platform) => {
    expect(isDevicePlatform(platform)).toBe(true);
  });

  it.each(['', 'web', 'Android'])('refuses %s as a platform', (raw) => {
    expect(isDevicePlatform(raw)).toBe(false);
  });

  it('has exactly the three states the table constrains', () => {
    expect([...DEVICE_STATUSES]).toEqual(['pending', 'approved', 'revoked']);
  });
});

// Plan 17, B-03: the permission the app reports, the same four words the contract declares.
describe('device notification permission', () => {
  it('has exactly the four words the app already works out', () => {
    expect([...DEVICE_NOTIFICATION_PERMISSIONS]).toEqual([
      'granted',
      'denied',
      'notAsked',
      'unavailable',
    ]);
  });

  it.each(DEVICE_NOTIFICATION_PERMISSIONS)('recognises %s as a permission', (permission) => {
    expect(isDeviceNotificationPermission(permission)).toBe(true);
  });

  it.each(['', 'Granted', 'blocked', 'not_asked'])('refuses %s as a permission', (raw) => {
    expect(isDeviceNotificationPermission(raw)).toBe(false);
  });
});
