import { describe, expect, it } from 'vitest';

import {
  Device,
  DeviceLabel,
  DeviceNotRegisteredError,
  DeviceRevokedError,
  INACTIVE_DEVICE_AFTER_MS,
  PENDING_DEVICE_TTL_MS,
  UserId,
} from '@domain/auth';
import {
  aDevice,
  anApprovedDevice,
  aRevokedDevice,
  registeredAt,
} from '../../../../support/builders/device.builder';

const later = new Date(registeredAt.getTime() + 60_000);

describe('Device', () => {
  // S-01: every device starts pending. Nothing registers itself into being allowed.
  it('is born pending, whatever the app sent', () => {
    const device = aDevice();

    expect(device.status).toBe('pending');
    expect(device.canDecide).toBe(false);
    expect(device.snapshot().approvedAt).toBeNull();
    expect(device.snapshot().revokedAt).toBeNull();
  });

  // S-12: no push token is a device that watches. It is not a refusal.
  it('accepts a registration with no push token', () => {
    expect(aDevice({ pushToken: null }).pushToken).toBeNull();
  });

  // S-11: an absent locale is a language, not a failure.
  it('falls back to en when the app named no language', () => {
    expect(aDevice({ locale: null }).locale.value).toBe('en');
  });

  it('rehydrates to something indistinguishable from what was registered', () => {
    const device = aDevice();

    expect(Device.restore(device.snapshot()).snapshot()).toEqual(device.snapshot());
  });

  describe('refresh', () => {
    // S-02: the app calls this on every launch. It updates and never adds, and never approves.
    it('updates what the app can tell us and leaves the status alone', () => {
      const refreshed = anApprovedDevice().refresh({
        name: 'Pixel 9',
        platform: 'android',
        appVersion: '1.1.0',
        pushToken: 'fresh-token',
        locale: 'en',
        model: 'Pixel 9',
        osVersion: 'Android 15',
        notificationPermission: 'granted',
        at: later,
      });

      expect(refreshed.snapshot()).toMatchObject({
        name: 'Pixel 9',
        appVersion: '1.1.0',
        pushToken: 'fresh-token',
        status: 'approved',
        lastSeenAt: later,
        registeredAt,
      });
      expect(refreshed.locale.value).toBe('en');
    });

    it('leaves a revoked device revoked — reopening the app does not undo a revocation', () => {
      const refreshed = aRevokedDevice().refresh({
        name: 'Pixel 8',
        platform: 'android',
        appVersion: '1.0.0',
        pushToken: 'fresh-token',
        locale: 'pt-BR',
        model: null,
        osVersion: null,
        notificationPermission: null,
        at: later,
      });

      expect(refreshed.status).toBe('revoked');
    });
  });

  // Plan 17, B-06 · S-11: the owner's label wins; without one, the name the app reports.
  describe('the name it is shown by', () => {
    it('is the reported name until the owner gives a label, and again once it is taken away', () => {
      const device = aDevice();
      const labelled = device.rename(DeviceLabel.create('Work phone'));

      expect(device.displayName).toBe('Pixel 8');
      expect(labelled.displayName).toBe('Work phone');
      expect(labelled.snapshot().name).toBe('Pixel 8');
      expect(labelled.clearLabel().displayName).toBe('Pixel 8');
    });

    // S-37, in the entity: the same label is the same object, so nothing is written or audited.
    it('is the same object for the same label, and for clearing no label', () => {
      const labelled = aDevice().rename(DeviceLabel.create('Work phone'));

      expect(labelled.rename(DeviceLabel.create(' Work phone '))).toBe(labelled);
      expect(aDevice().clearLabel().snapshot().label).toBeNull();
      const plain = aDevice();
      expect(plain.clearLabel()).toBe(plain);
    });

    // S-36, in the entity: reopening the app rewrites the reported name, never the label.
    it('keeps the label when the app reopens under another name', () => {
      const reopened = aDevice().rename(DeviceLabel.create('Work phone')).refresh({
        name: 'SM-S918B',
        platform: 'android',
        appVersion: '1.0.0',
        pushToken: null,
        locale: 'en',
        model: null,
        osVersion: null,
        notificationPermission: null,
        at: later,
      });

      expect(reopened.displayName).toBe('Work phone');
      expect(reopened.snapshot().name).toBe('SM-S918B');
    });
  });

  // Plan 17, S-18, in the entity: two launches whose requests cross keep the later instant.
  it('never moves the last access backwards on a refresh', () => {
    const seen = aDevice({ at: later }).refresh({
      name: 'Pixel 8',
      platform: 'android',
      appVersion: '1.0.0',
      pushToken: null,
      locale: 'en',
      model: null,
      osVersion: null,
      notificationPermission: null,
      at: registeredAt,
    });

    expect(seen.snapshot().lastSeenAt).toEqual(later);
  });

  // Plan 17, B-06: what the phone reports, kept as it came; a new registration has no label and no
  // last push.
  it('keeps what the phone reports, and starts with no label and no last push', () => {
    const device = aDevice({
      model: 'Pixel 8',
      osVersion: 'Android 15',
      notificationPermission: 'denied',
    });

    expect(device.snapshot()).toMatchObject({
      model: 'Pixel 8',
      osVersion: 'Android 15',
      notificationPermission: 'denied',
      label: null,
      lastPush: null,
    });
  });

  // Plan 17, S-28: the pending deadline is the registration plus seven days.
  it('says when a pending registration expires, and nothing for any other status', () => {
    expect(aDevice().pendingExpiresAt()).toEqual(
      new Date(registeredAt.getTime() + PENDING_DEVICE_TTL_MS),
    );
    expect(anApprovedDevice().pendingExpiresAt()).toBeNull();
    expect(aRevokedDevice().pendingExpiresAt()).toBeNull();
  });

  // Plan 17, D-09 (the flag B-09 reads; its threshold and the job are B-14's).
  it('flags an approved device unseen past the threshold, and never a pending or revoked one', () => {
    const past = new Date(registeredAt.getTime() + INACTIVE_DEVICE_AFTER_MS + 1);
    const atTheThreshold = new Date(registeredAt.getTime() + INACTIVE_DEVICE_AFTER_MS);

    expect(anApprovedDevice().isInactive(past)).toBe(true);
    expect(anApprovedDevice().isInactive(atTheThreshold)).toBe(false);
    expect(aDevice().isInactive(past)).toBe(false);
    expect(aRevokedDevice().isInactive(past)).toBe(false);
  });

  describe('approve', () => {
    it('lets a pending device decide, and records when', () => {
      const device = aDevice().approve(later);

      expect(device.status).toBe('approved');
      expect(device.canDecide).toBe(true);
      expect(device.snapshot().approvedAt).toEqual(later);
    });

    it('is the same object when the device is already approved — a second click is not a second approval', () => {
      const approved = anApprovedDevice();

      expect(approved.approve(later)).toBe(approved);
    });

    // S-10: revoked is terminal, which is what makes the race deterministic.
    it('refuses a revoked device', () => {
      expect(() => aRevokedDevice().approve(later)).toThrow(DeviceRevokedError);
    });
  });

  describe('revoke', () => {
    it('takes the device out, and records when', () => {
      const device = anApprovedDevice().revoke(later);

      expect(device.status).toBe('revoked');
      expect(device.canDecide).toBe(false);
      expect(device.snapshot().revokedAt).toEqual(later);
    });

    // S-09: revoking twice is the same fact stated twice.
    it('is the same object when the device is already revoked', () => {
      const revoked = aRevokedDevice();

      expect(revoked.revoke(later)).toBe(revoked);
    });

    it('revokes a device nobody ever approved', () => {
      expect(aDevice().revoke(later).status).toBe('revoked');
    });
  });

  // S-10: both orders end revoked, which is the safe end.
  it('ends revoked whichever way an approval and a revocation race', () => {
    const revokedThenApproved = () => aDevice().revoke(later).approve(later);

    expect(aDevice().approve(later).revoke(later).status).toBe('revoked');
    expect(revokedThenApproved).toThrow(DeviceRevokedError);
  });

  describe('hasPendingExpired', () => {
    const day = 24 * 60 * 60 * 1000;
    const at = (days: number) => new Date(registeredAt.getTime() + days * day);

    // S-60: the sixth day is still approvable, the eighth is gone.
    it('is false on the sixth day and true on the eighth', () => {
      expect(aDevice().hasPendingExpired(at(6))).toBe(false);
      expect(aDevice().hasPendingExpired(at(8))).toBe(true);
    });

    it('is false exactly on the deadline — the boundary belongs to the device', () => {
      expect(
        aDevice().hasPendingExpired(new Date(registeredAt.getTime() + PENDING_DEVICE_TTL_MS)),
      ).toBe(false);
    });

    it.each([
      ['approved', anApprovedDevice()],
      ['revoked', aRevokedDevice()],
    ])('never expires a %s device — only a forgotten registration goes', (_, device) => {
      expect(device.hasPendingExpired(at(30))).toBe(false);
    });
  });

  describe('ensureCanDecide', () => {
    it('lets an approved device through', () => {
      expect(() => anApprovedDevice().ensureCanDecide()).not.toThrow();
    });

    // S-04 and S-05: two errors, because they say different things to whoever holds the phone.
    it('refuses a pending device with DEVICE_NOT_REGISTERED', () => {
      expect(() => aDevice().ensureCanDecide()).toThrow(DeviceNotRegisteredError);
      expect(() => aDevice().ensureCanDecide()).toThrow(
        expect.objectContaining({ code: 'DEVICE_NOT_REGISTERED' }) as Error,
      );
    });

    it('refuses a revoked device with DEVICE_REVOKED', () => {
      expect(() => aRevokedDevice().ensureCanDecide()).toThrow(DeviceRevokedError);
      expect(() => aRevokedDevice().ensureCanDecide()).toThrow(
        expect.objectContaining({ code: 'DEVICE_REVOKED' }) as Error,
      );
    });
  });

  // S-59: the identity is the pair, so the same phone under two accounts is two devices.
  it('keeps the owner it was registered under', () => {
    const other = UserId.create('auth|other');

    expect(aDevice({ userId: other }).userId.value).toBe('auth|other');
    expect(aDevice().userId.value).toBe('auth|owner');
  });
});
