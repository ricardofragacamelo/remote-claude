import { describe, expect, expectTypeOf, it } from 'vitest';

import { DEVICE_REGISTER_PAYLOAD_LIMITS } from '@remote-claude/contracts';
import type { DeviceRegisterPayload } from '@remote-claude/contracts';

import { registerDeviceSchema, toDeviceDto } from '@adapter/inbound/http/devices/devices.dto';
import type { RegisterDeviceBody } from '@adapter/inbound/http/devices/devices.dto';
import { anApprovedDevice, aDevice } from '../../../../../support/builders/device.builder';

const valid = {
  installId: 'install-1',
  name: 'Pixel 8',
  platform: 'android',
  appVersion: '1.0.0',
};

describe('the register-device payload', () => {
  it('accepts the four fields the app always sends', () => {
    expect(registerDeviceSchema.safeParse(valid).success).toBe(true);
  });

  // S-12: no push token is a device that watches, not a refusal.
  it('accepts a registration with no push token and no language', () => {
    const parsed = registerDeviceSchema.safeParse(valid);

    expect(parsed.success && parsed.data.pushToken).toBeUndefined();
    expect(parsed.success && parsed.data.locale).toBeUndefined();
  });

  it.each([
    ['an empty install id', { ...valid, installId: '' }],
    ['an empty name', { ...valid, name: '' }],
    ['a platform this build does not have', { ...valid, platform: 'kaios' }],
    ['a language this build does not speak', { ...valid, locale: 'fr' }],
    ['an empty push token', { ...valid, pushToken: '' }],
    ['no install id at all', { name: 'Pixel 8', platform: 'android', appVersion: '1.0.0' }],
  ])('refuses %s', (_, body) => {
    expect(registerDeviceSchema.safeParse(body).success).toBe(false);
  });

  it('refuses an install id longer than the column will take', () => {
    expect(registerDeviceSchema.safeParse({ ...valid, installId: 'x'.repeat(201) }).success).toBe(
      false,
    );
  });
});

/**
 * Every field as present and writable, with its value type alone. Zod infers `field?: T | undefined`
 * and the generator `readonly field?: T`; what has to agree between them is which fields exist and
 * what each one holds.
 */
type Present<T> = { -readonly [K in keyof T]-?: NonNullable<T[K]> };

// Plan 17, B-03: three optional fields, and an app that sends none of them still registers.
describe('the register-device payload — what the phone says about itself (plan 17)', () => {
  const reported = {
    ...valid,
    model: 'Pixel 8',
    osVersion: 'Android 15',
    notificationPermission: 'granted',
  };

  // S-03: the edge validates exactly the fields the shared schema declares — no more, no fewer.
  it('declares the same fields as the generated contract — S-03', () => {
    expectTypeOf<keyof RegisterDeviceBody>().toEqualTypeOf<keyof DeviceRegisterPayload>();
    expectTypeOf<Present<RegisterDeviceBody>>().toEqualTypeOf<Present<DeviceRegisterPayload>>();
    expect(DEVICE_REGISTER_PAYLOAD_LIMITS).toEqual({
      model: { maxLength: 100 },
      osVersion: { maxLength: 50 },
    });
  });

  it('accepts the model, the system version and the permission', () => {
    const parsed = registerDeviceSchema.safeParse(reported);

    expect(parsed.success && parsed.data).toMatchObject({
      model: 'Pixel 8',
      osVersion: 'Android 15',
      notificationPermission: 'granted',
    });
  });

  // S-01, at this edge: an app built before plan 17 is not refused.
  it('leaves all three absent when an older app sends none — S-01', () => {
    const parsed = registerDeviceSchema.safeParse(valid);

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data).not.toHaveProperty('model');
    expect(parsed.success && parsed.data).not.toHaveProperty('notificationPermission');
  });

  it.each(['granted', 'denied', 'notAsked', 'unavailable'])(
    'accepts %s as the notification permission',
    (notificationPermission) => {
      expect(registerDeviceSchema.safeParse({ ...valid, notificationPermission }).success).toBe(
        true,
      );
    },
  );

  it('accepts a model of exactly 100 characters and a system version of exactly 50', () => {
    const atTheLimit = { ...valid, model: 'm'.repeat(100), osVersion: 'v'.repeat(50) };

    expect(registerDeviceSchema.safeParse(atTheLimit).success).toBe(true);
  });

  // S-02, at this edge.
  it.each([
    ['a model of 101 characters', { model: 'm'.repeat(101) }],
    ['a system version of 51 characters', { osVersion: 'v'.repeat(51) }],
    ['an empty model', { model: '' }],
    ['an empty system version', { osVersion: '' }],
    ['a permission outside the four words', { notificationPermission: 'blocked' }],
    ['a permission in another case', { notificationPermission: 'Granted' }],
    ['a model that is not text', { model: 8 }],
  ])('refuses %s — S-02', (_, extra) => {
    expect(registerDeviceSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
  });
});

describe('the device the client sees', () => {
  // S-14, at this edge: the token is a credential for reaching somebody's phone. It does not go
  // out truncated, hashed or last-six — it does not go out.
  it('never carries the push token, in any form', () => {
    const dto = toDeviceDto(aDevice({ pushToken: 'push-token-abcdef' }));

    expect(JSON.stringify(dto)).not.toContain('abcdef');
    expect(JSON.stringify(dto)).not.toContain('push-token');
    expect(Object.keys(dto)).not.toContain('pushToken');
  });

  // What the screen can act on is whether the device is reachable at all.
  it('says whether there is a token, which is what the screen can act on', () => {
    expect(toDeviceDto(aDevice({ pushToken: 'anything' })).pushEnabled).toBe(true);
    expect(toDeviceDto(aDevice({ pushToken: null })).pushEnabled).toBe(false);
  });

  it('carries the state and its instants as ISO strings', () => {
    const dto = toDeviceDto(anApprovedDevice());

    expect(dto).toMatchObject({
      id: 'dev_1',
      name: 'Pixel 8',
      platform: 'android',
      appVersion: '1.0.0',
      locale: 'pt-BR',
      status: 'approved',
      registeredAt: '2026-09-18T10:00:00.000Z',
      approvedAt: '2026-09-18T10:00:00.000Z',
      revokedAt: null,
    });
  });

  it('never carries the install id either — the browser has no use for it', () => {
    expect(Object.keys(toDeviceDto(aDevice()))).not.toContain('installId');
  });
});
