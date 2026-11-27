import { describe, expect, expectTypeOf, it } from 'vitest';

import { DEVICE_REGISTER_PAYLOAD_LIMITS } from '@remote-claude/contracts';
import type { DeviceRegisterPayload } from '@remote-claude/contracts';

import {
  registerDeviceSchema,
  renameDeviceSchema,
  revokeDevicesSchema,
  toDeviceDto,
  toDeviceListDto,
  toDeviceRevocationsDto,
} from '@adapter/inbound/http/devices/devices.dto';
import { DeviceNotFoundError as NotFound } from '@domain/auth';
import type { DeviceView } from '@application/auth';
import { Device, verificationCodeOf } from '@domain/auth';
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

/** A device as a route answers it, with the derived facts a test may want to vary. */
function view(device: Device, overrides: Partial<Omit<DeviceView, 'device'>> = {}): DeviceView {
  return {
    device,
    verificationCode: verificationCodeOf(device.installId),
    connected: false,
    pendingExpiresAt: device.pendingExpiresAt(),
    inactive: false,
    ...overrides,
  };
}

describe('the device the client sees', () => {
  // S-14, at this edge: the token is a credential for reaching somebody's phone. It does not go
  // out truncated, hashed or last-six — it does not go out.
  it('never carries the push token, in any form', () => {
    const dto = toDeviceDto(view(aDevice({ pushToken: 'push-token-abcdef' })));

    expect(JSON.stringify(dto)).not.toContain('abcdef');
    expect(JSON.stringify(dto)).not.toContain('push-token');
    expect(Object.keys(dto)).not.toContain('pushToken');
  });

  // What the screen can act on is whether the device is reachable at all.
  it('says whether there is a token, which is what the screen can act on', () => {
    expect(toDeviceDto(view(aDevice({ pushToken: 'anything' }))).pushEnabled).toBe(true);
    expect(toDeviceDto(view(aDevice({ pushToken: null }))).push.tokenPresent).toBe(false);
  });

  it('carries the state and its instants as ISO strings', () => {
    const dto = toDeviceDto(view(anApprovedDevice()));

    expect(dto).toMatchObject({
      id: 'dev_1',
      name: 'Pixel 8',
      displayName: 'Pixel 8',
      reportedName: 'Pixel 8',
      label: null,
      platform: 'android',
      appVersion: '1.0.0',
      locale: 'pt-BR',
      status: 'approved',
      registeredAt: '2026-09-18T10:00:00.000Z',
      approvedAt: '2026-09-18T10:00:00.000Z',
      revokedAt: null,
      pendingExpiresAt: null,
    });
  });

  // S-30, at this edge.
  it('never carries the install id either, whole — the browser has no use for it — S-30', () => {
    const dto = toDeviceDto(view(aDevice({ installId: 'install-1234567890' })));

    expect(Object.keys(dto)).not.toContain('installId');
    expect(JSON.stringify(dto)).not.toContain('install-1234567890');
  });

  // Plan 17, B-09: the enriched shape.
  it('carries the label, what the phone reports, the derived facts and the push state', () => {
    const device = Device.restore({
      ...aDevice({
        model: 'Pixel 8',
        osVersion: 'Android 15',
        notificationPermission: 'denied',
      }).snapshot(),
      label: 'Work phone',
      lastPush: { at: new Date('2026-09-18T11:00:00.000Z'), outcome: 'tokenRejected' },
    });

    const dto = toDeviceDto(view(device, { connected: true, inactive: true }));

    expect(dto).toMatchObject({
      displayName: 'Work phone',
      label: 'Work phone',
      reportedName: 'Pixel 8',
      model: 'Pixel 8',
      osVersion: 'Android 15',
      verificationCode: verificationCodeOf('install-1'),
      connected: true,
      inactive: true,
      pendingExpiresAt: '2026-09-25T10:00:00.000Z',
      push: {
        tokenPresent: true,
        osPermission: 'denied',
        lastDelivery: { at: '2026-09-18T11:00:00.000Z', outcome: 'tokenRejected' },
      },
    });
  });

  it('answers the list with whether a push can go out at all', () => {
    const listed = toDeviceListDto({ devices: [view(aDevice())], pushConfigured: false });

    expect(listed.pushConfigured).toBe(false);
    expect(listed.devices.map((device) => device.id)).toEqual(['dev_1']);
  });
});

describe('the label the owner gives (plan 17, B-10)', () => {
  // S-34, at this edge: 60 passes, 61 does not; empty, blank and control characters do not.
  it('accepts 1 to 60 characters after trimming, and null', () => {
    expect(renameDeviceSchema.parse({ label: `  ${'a'.repeat(60)}  ` }).label).toBe('a'.repeat(60));
    expect(renameDeviceSchema.parse({ label: 'x' }).label).toBe('x');
    expect(renameDeviceSchema.parse({ label: null }).label).toBeNull();
  });

  it.each([
    ['an empty label', { label: '' }],
    ['a label of spaces', { label: '   ' }],
    ['a label of 61 characters', { label: 'a'.repeat(61) }],
    ['a label with a newline', { label: 'Work\nphone' }],
    ['a label with a tab', { label: 'Work\tphone' }],
    ['no label at all', {}],
    ['a label that is not text', { label: 8 }],
    ['a field nobody asked for', { label: 'ok', name: 'Pixel 9' }],
  ])('refuses %s — S-34', (_, body) => {
    expect(renameDeviceSchema.safeParse(body).success).toBe(false);
  });
});

// Plan 17, B-11: the batch, at the edge.
describe('the batch revocation payload — plan 17, B-11', () => {
  const ids = (count: number): string[] =>
    Array.from({ length: count }, (_, index) => `dev_${String(index)}`);

  // S-42
  it('takes one id, and fifty — S-42', () => {
    expect(revokeDevicesSchema.safeParse({ deviceIds: ids(1) }).success).toBe(true);
    expect(revokeDevicesSchema.safeParse({ deviceIds: ids(50) }).success).toBe(true);
  });

  // S-42
  it.each([
    ['none', { deviceIds: [] }],
    ['fifty-one', { deviceIds: ids(51) }],
    ['an id that is not text', { deviceIds: [42] }],
    ['an empty id', { deviceIds: [''] }],
    ['no list', {}],
    ['a field beside it', { deviceIds: ['dev_1'], all: true }],
  ])('refuses %s — S-42', (_label, body) => {
    expect(revokeDevicesSchema.safeParse(body).success).toBe(false);
  });

  it('answers each item, with the error envelope only on the ones not taken out', () => {
    const payload = toDeviceRevocationsDto([
      { deviceId: 'dev_1', outcome: 'revoked', error: null },
      { deviceId: 'dev_2', outcome: 'unchanged', error: null },
      { deviceId: 'dev_3', outcome: 'notFound', error: new NotFound('dev_3') },
      { deviceId: 'dev_4', outcome: 'failed', error: new Error('the trail is away') },
    ]);

    expect(payload.results).toEqual([
      { deviceId: 'dev_1', outcome: 'revoked' },
      { deviceId: 'dev_2', outcome: 'unchanged' },
      {
        deviceId: 'dev_3',
        outcome: 'notFound',
        error: expect.objectContaining({ code: 'NOT_FOUND' }) as unknown,
      },
      {
        deviceId: 'dev_4',
        outcome: 'failed',
        error: { code: 'INTERNAL_ERROR', messageKey: 'common.error.unexpected' },
      },
    ]);
    // What went wrong stays in the log: the envelope never carries the database's words.
    expect(JSON.stringify(payload)).not.toContain('the trail is away');
  });
});
