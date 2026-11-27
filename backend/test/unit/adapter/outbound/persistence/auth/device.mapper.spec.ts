import { describe, expect, it } from 'vitest';

import {
  UnreadableDeviceRowError,
  toEntity,
  toRow,
} from '@adapter/outbound/persistence/auth/device.mapper';
import { Device } from '@domain/auth';
import { anApprovedDevice, aDevice } from '../../../../../support/builders/device.builder';

const now = new Date('2026-09-18T12:00:00.000Z');

const row = {
  id: 'dev_1',
  userId: 'auth|owner',
  installId: 'install-1',
  name: 'Pixel 8',
  platform: 'android',
  appVersion: '1.0.0',
  label: null,
  pushToken: 'push-token-abcdef',
  locale: 'pt-BR',
  model: null,
  osVersion: null,
  notificationPermission: null,
  status: 'pending',
  registeredAt: new Date('2026-09-18T10:00:00.000Z'),
  lastSeenAt: new Date('2026-09-18T10:00:00.000Z'),
  approvedAt: null,
  revokedAt: null,
  lastPushAt: null,
  lastPushOutcome: null,
  createdAt: now,
  updatedAt: now,
};

describe('the device mapper', () => {
  it('reads a row back as the device it was', () => {
    expect(toEntity(row).snapshot()).toEqual(aDevice().snapshot());
  });

  it('writes a device as the row the table expects, stamping updatedAt here', () => {
    expect(toRow(anApprovedDevice(), now)).toMatchObject({
      id: 'dev_1',
      userId: 'auth|owner',
      installId: 'install-1',
      status: 'approved',
      locale: 'pt-BR',
      updatedAt: now,
    });
  });

  it('round-trips without losing anything', () => {
    const device = Device.restore({
      ...anApprovedDevice({
        model: 'Pixel 8',
        osVersion: 'Android 15',
        notificationPermission: 'denied',
      }).snapshot(),
      label: 'Work phone',
      lastPush: { at: now, outcome: 'tokenRejected' },
    });
    const written = toRow(device, now);

    // Spread back over the read shape: the insert type leaves the defaulted columns optional,
    // and a row coming out of the table never has them absent.
    expect(
      toEntity({
        ...row,
        ...written,
        pushToken: written.pushToken ?? null,
        label: written.label ?? null,
        model: written.model ?? null,
        osVersion: written.osVersion ?? null,
        notificationPermission: written.notificationPermission ?? null,
        approvedAt: written.approvedAt ?? null,
        revokedAt: written.revokedAt ?? null,
        lastPushAt: written.lastPushAt ?? null,
        lastPushOutcome: written.lastPushOutcome ?? null,
        createdAt: now,
        updatedAt: now,
      }).snapshot(),
    ).toEqual(device.snapshot());
  });

  // A row the code cannot read is a schema ahead of this build. Guessing which of the three it
  // meant is how a revoked device comes back as pending.
  it('refuses a status this build does not know', () => {
    expect(() => toEntity({ ...row, status: 'quarantined' })).toThrow(UnreadableDeviceRowError);
  });

  it('refuses a platform this build does not know', () => {
    expect(() => toEntity({ ...row, platform: 'kaios' })).toThrow(UnreadableDeviceRowError);
  });

  // Plan 17, B-06: what the app reports is read back; a word a newer app reports and this build does
  // not know reads as "the app did not say", never as a failure that takes the phone off the list.
  it('reads a notification permission it does not know as unsaid', () => {
    expect(toEntity({ ...row, notificationPermission: 'provisional' }).snapshot()).toMatchObject({
      notificationPermission: null,
    });
    expect(toEntity({ ...row, notificationPermission: 'denied' }).snapshot()).toMatchObject({
      notificationPermission: 'denied',
    });
  });

  it('reads the last push only when both halves are there and the outcome is known', () => {
    expect(
      toEntity({ ...row, lastPushAt: now, lastPushOutcome: 'delivered' }).snapshot().lastPush,
    ).toEqual({ at: now, outcome: 'delivered' });
    expect(
      toEntity({ ...row, lastPushAt: now, lastPushOutcome: 'bounced' }).snapshot().lastPush,
    ).toBeNull();
    expect(
      toEntity({ ...row, lastPushAt: null, lastPushOutcome: 'delivered' }).snapshot().lastPush,
    ).toBeNull();
    expect(
      toEntity({ ...row, lastPushAt: now, lastPushOutcome: null }).snapshot().lastPush,
    ).toBeNull();
  });

  // A locale it does not know is a language, never a failure: the push still has to go out.
  it('falls back to en for a locale this build does not speak', () => {
    expect(toEntity({ ...row, locale: 'fr' }).locale.value).toBe('en');
  });
});
