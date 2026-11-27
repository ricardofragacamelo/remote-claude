import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  ApproveDeviceUseCase,
  DEVICE_SEEN_WINDOW_MS,
  DeviceViews,
  ForgetPushTokenUseCase,
  GetDeviceUseCase,
  ListDevicesUseCase,
  RecordPushDeliveryUseCase,
  RegisterDeviceUseCase,
  RenameDeviceUseCase,
  RevokeDeviceUseCase,
  TouchDeviceUseCase,
} from '@application/auth';
import type { DeviceConnections, DeviceContext, PushReadiness } from '@application/auth';
import {
  DeviceNotFoundError,
  DeviceRenameForbiddenError,
  DeviceRevokedError,
  INACTIVE_DEVICE_AFTER_MS,
  InvalidDeviceLabelError,
  PENDING_DEVICE_TTL_MS,
  UserId,
  verificationCodeOf,
} from '@domain/auth';
import type { UserId as UserIdType } from '@domain/auth';
import {
  aDevice,
  anApprovedDevice,
  aRevokedDevice,
  deviceOwner,
  registeredAt,
} from '../../../support/builders/device.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryDeviceRepository } from '../../../support/fakes/in-memory-device.repository';
import { RecordingAuditEvents } from '../../../support/fakes/recording-audit-events';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const other = UserId.create('auth|other');
const DAY = 24 * 60 * 60 * 1000;

/** The sockets open per installation, as the registry in memory would answer. */
class OpenSockets implements DeviceConnections {
  readonly open = new Set<string>();
  readonly closed: string[] = [];

  closeForDevice(_userId: UserIdType, installId: string): number {
    this.closed.push(installId);
    this.open.delete(installId);
    return 1;
  }

  countForDevice(_userId: UserIdType, installId: string): number {
    return this.open.has(installId) ? 1 : 0;
  }
}

let devices: InMemoryDeviceRepository;
let events: RecordingAuditEvents;
let clock: FixedClock;
let sockets: OpenSockets;

const context = (): DeviceContext => ({
  devices,
  trail: new RecordAuditEventUseCase(events, new SequentialIds()),
  clock,
});

beforeEach(() => {
  devices = new InMemoryDeviceRepository();
  events = new RecordingAuditEvents();
  clock = new FixedClock(new Date(registeredAt.getTime() + 60_000));
  sockets = new OpenSockets();
});

const registration = {
  userId: deviceOwner,
  installId: 'install-1',
  name: 'Pixel 8',
  platform: 'android',
  appVersion: '1.0.0',
  pushToken: 'push-token-abcdef',
  locale: 'pt-BR',
  model: 'Pixel 8',
  osVersion: 'Android 15',
  notificationPermission: 'granted',
} as const;

const register = (): RegisterDeviceUseCase =>
  new RegisterDeviceUseCase(context(), new SequentialIds('dev_'));

const approve = (): ApproveDeviceUseCase =>
  new ApproveDeviceUseCase(context(), { approved: () => undefined }, 300_000);

const revoke = (): RevokeDeviceUseCase => new RevokeDeviceUseCase(context(), sockets);

/**
 * Plan 17, B-05: no write puts back a status it read. Each scenario makes another request land
 * between this one's read and its write — the race the old whole-row `save()` lost.
 */
describe('the guard on the device row (plan 17, B-05)', () => {
  // S-06
  it('keeps a device revoked when the app reopens across the revocation — S-06', async () => {
    devices.seed(anApprovedDevice());
    devices.before('refresh', () => {
      devices.seed(aRevokedDevice({ at: clock.now() }));
    });

    const answered = await register().execute({ ...registration, name: 'Pixel 9' });

    expect(answered.status).toBe('revoked');
    expect(answered.snapshot().name).toBe('Pixel 9');
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('revoked');
    expect(events.kinds).toEqual([]);
  });

  // S-07, at the use case: the token handed in is the refused one, not whatever is stored now.
  it('erases a refused token only while it is still the stored one — S-07', async () => {
    devices.seed(anApprovedDevice({ pushToken: 'rotated-token' }));

    const erased = await new ForgetPushTokenUseCase(context()).execute(
      deviceOwner,
      'dev_1',
      'push-token-abcdef',
    );

    expect(erased).toBe(false);
    expect((await devices.findById(deviceOwner, 'dev_1'))?.pushToken).toBe('rotated-token');
  });

  // S-08
  it('erases a refused token without touching a revocation — S-08', async () => {
    devices.seed(aRevokedDevice());

    expect(
      await new ForgetPushTokenUseCase(context()).execute(
        deviceOwner,
        'dev_1',
        'push-token-abcdef',
      ),
    ).toBe(true);

    const stored = await devices.findById(deviceOwner, 'dev_1');
    expect(stored?.status).toBe('revoked');
    expect(stored?.pushToken).toBeNull();
  });

  // S-09, S-10: the approval read a pending device; the revocation landed before it wrote.
  it('refuses an approval that a revocation overtook, and audits nothing — S-09, S-10', async () => {
    devices.seed(aDevice());
    devices.before('approve', () => {
      devices.seed(aRevokedDevice({ at: clock.now() }));
    });

    await expect(
      approve().execute({
        userId: deviceOwner,
        deviceId: 'dev_1',
        callerInstallId: null,
        authTime: clock.now(),
      }),
    ).rejects.toThrow(DeviceRevokedError);
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('revoked');
    expect(events.kinds).toEqual([]);
  });

  it('answers an approval another tab already made, without a second trail row', async () => {
    devices.seed(aDevice());
    devices.before('approve', () => {
      devices.seed(anApprovedDevice());
    });

    const approved = await approve().execute({
      userId: deviceOwner,
      deviceId: 'dev_1',
      callerInstallId: null,
      authTime: clock.now(),
    });

    expect(approved.status).toBe('approved');
    expect(events.kinds).toEqual([]);
  });

  it('answers NOT_FOUND for an approval whose pending row was swept in the meantime', async () => {
    const device = aDevice();
    devices.seed(device);
    devices.before('approve', () => {
      devices.remove(device);
    });

    await expect(
      approve().execute({
        userId: deviceOwner,
        deviceId: 'dev_1',
        callerInstallId: null,
        authTime: clock.now(),
      }),
    ).rejects.toThrow(DeviceNotFoundError);
  });

  it('records one revocation when two race: the second writes nothing and audits nothing', async () => {
    devices.seed(anApprovedDevice());
    devices.before('revoke', () => {
      devices.seed(aRevokedDevice({ at: clock.now() }));
    });

    const revoked = await revoke().execute(deviceOwner, 'dev_1');

    expect(revoked.status).toBe('revoked');
    expect(events.kinds).toEqual([]);
    // The sockets go all the same: that is usually why somebody clicked again.
    expect(sockets.closed).toEqual(['install-1']);
  });

  it('answers NOT_FOUND for a revocation whose pending row was swept in the meantime', async () => {
    const device = aDevice();
    devices.seed(device);
    devices.before('revoke', () => {
      devices.remove(device);
    });

    await expect(revoke().execute(deviceOwner, 'dev_1')).rejects.toThrow(DeviceNotFoundError);
  });

  it('registers afresh when the known pending row is swept between the read and the refresh', async () => {
    const device = aDevice();
    devices.seed(device);
    devices.before('refresh', () => {
      devices.remove(device);
    });

    const registered = await register().execute(registration);

    expect(registered.id).not.toBe('dev_1');
    expect(registered.status).toBe('pending');
    expect(events.kinds).toEqual(['device.registered']);
  });

  it('joins the registration that won a race to insert the same installation', async () => {
    devices.before('insert', () => {
      devices.seed(anApprovedDevice({ id: 'dev_winner' }));
    });

    const joined = await register().execute({ ...registration, name: 'Pixel 9' });

    expect(joined.id).toBe('dev_winner');
    expect(joined.status).toBe('approved');
    expect(joined.snapshot().name).toBe('Pixel 9');
    expect(events.kinds).toEqual([]);
  });

  it('answers the unsaved device when the winner is gone again before it is refreshed', async () => {
    const winner = aDevice({ id: 'dev_winner' });
    devices.before('insert', () => {
      devices.seed(winner);
      devices.before('refresh', () => {
        devices.remove(winner);
      });
    });

    const answered = await register().execute(registration);

    expect(answered.status).toBe('pending');
    expect(devices.rows.size).toBe(0);
  });

  it('answers the unsaved device when the winner of the insert is already gone when looked up', async () => {
    // The insert lost to a registration the sweep then took, before this call could read it.
    vi.spyOn(devices, 'insert').mockResolvedValueOnce(false);

    const answered = await register().execute(registration);

    expect(answered.status).toBe('pending');
    expect(events.kinds).toEqual([]);
  });

  it('stores what the phone reports about itself, and never touches the label on a reopening', async () => {
    devices.seed(anApprovedDevice());
    await new RenameDeviceUseCase(context()).execute({
      userId: deviceOwner,
      deviceId: 'dev_1',
      label: 'Work phone',
      callerInstallId: null,
    });

    const reopened = await register().execute({ ...registration, name: 'SM-S918B' });

    expect(reopened.snapshot()).toMatchObject({
      name: 'SM-S918B',
      label: 'Work phone',
      model: 'Pixel 8',
      osVersion: 'Android 15',
      notificationPermission: 'granted',
    });
    expect(reopened.displayName).toBe('Work phone');
  });
});

describe('TouchDeviceUseCase (plan 17, B-07)', () => {
  const touch = (): TouchDeviceUseCase => new TouchDeviceUseCase(context());

  it('moves the last access of a device once per window', async () => {
    devices.seed(anApprovedDevice());
    clock.set(new Date(registeredAt.getTime() + DEVICE_SEEN_WINDOW_MS + 1));

    expect(await touch().execute(deviceOwner, 'install-1')).toBe(true);
    clock.advance(DEVICE_SEEN_WINDOW_MS);
    expect(await touch().execute(deviceOwner, 'install-1')).toBe(false);
    clock.advance(1);
    expect(await touch().execute(deviceOwner, 'install-1')).toBe(true);
  });

  it('touches nothing for a revoked or an unknown installation', async () => {
    devices.seed(aRevokedDevice());
    clock.advance(DAY);

    expect(await touch().execute(deviceOwner, 'install-1')).toBe(false);
    expect(await touch().execute(deviceOwner, 'install-nope')).toBe(false);
  });
});

describe('RecordPushDeliveryUseCase (plan 17, B-08)', () => {
  const record = (): RecordPushDeliveryUseCase => new RecordPushDeliveryUseCase(context());

  it('keeps the outcome and the instant on that device, and on that one only', async () => {
    devices.seed(anApprovedDevice(), anApprovedDevice({ id: 'dev_2', installId: 'install-2' }));

    await record().execute({ userId: deviceOwner, deviceId: 'dev_1', outcome: 'delivered' });

    expect((await devices.findById(deviceOwner, 'dev_1'))?.snapshot().lastPush).toEqual({
      at: clock.now(),
      outcome: 'delivered',
    });
    expect((await devices.findById(deviceOwner, 'dev_2'))?.snapshot().lastPush).toBeNull();
  });

  // S-25
  it('neither fails nor revives a device revoked or gone before the outcome came back — S-25', async () => {
    devices.seed(aRevokedDevice());

    expect(
      await record().execute({ userId: deviceOwner, deviceId: 'dev_1', outcome: 'failed' }),
    ).toBe(true);
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('revoked');
    expect(
      await record().execute({ userId: deviceOwner, deviceId: 'dev_gone', outcome: 'failed' }),
    ).toBe(false);
  });
});

describe('RenameDeviceUseCase (plan 17, B-10)', () => {
  const rename = (label: string | null, callerInstallId: string | null = null) =>
    new RenameDeviceUseCase(context()).execute({
      userId: deviceOwner,
      deviceId: 'dev_1',
      label,
      callerInstallId,
    });

  // S-33, at the use case
  it('writes the trimmed label and records the label before and after', async () => {
    devices.seed(anApprovedDevice());

    const renamed = await rename('  Work phone  ');

    expect(renamed.displayName).toBe('Work phone');
    expect(events.kinds).toEqual(['device.renamed']);
    expect(events.appended[0]?.snapshot().details).toEqual({ from: null, to: 'Work phone' });
  });

  // S-35
  it('takes the label away with null, back to the reported name', async () => {
    devices.seed(anApprovedDevice());
    await rename('Work phone');

    const cleared = await rename(null);

    expect(cleared.displayName).toBe('Pixel 8');
    expect(events.appended[1]?.snapshot().details).toEqual({ from: 'Work phone', to: null });
  });

  // S-37
  it('writes and records nothing for the same label again', async () => {
    devices.seed(anApprovedDevice());
    await rename('Work phone');
    devices.writes = 0;

    await rename(' Work phone ');

    expect(devices.writes).toBe(0);
    expect(events.kinds).toEqual(['device.renamed']);
  });

  // S-38
  it('refuses a caller that is a device, before reading anything', async () => {
    devices.seed(anApprovedDevice());

    await expect(rename('Mine now', 'install-1')).rejects.toThrow(DeviceRenameForbiddenError);
    expect(events.kinds).toEqual([]);
  });

  // S-34, at the rule
  it('refuses a label the rule does not allow', async () => {
    devices.seed(anApprovedDevice());

    await expect(rename('   ')).rejects.toThrow(InvalidDeviceLabelError);
  });

  // S-39
  it('answers NOT_FOUND for a device of somebody else', async () => {
    devices.seed(anApprovedDevice({ userId: other }));

    await expect(rename('Mine')).rejects.toThrow(DeviceNotFoundError);
  });

  it('answers NOT_FOUND when the row goes between the read and the write', async () => {
    const device = aDevice();
    devices.seed(device);
    devices.before('relabel', () => {
      devices.remove(device);
    });

    await expect(rename('Mine')).rejects.toThrow(DeviceNotFoundError);
    expect(events.kinds).toEqual([]);
  });
});

describe('reading the devices (plan 17, B-09)', () => {
  let configured: boolean;
  const readiness: PushReadiness = { isConfigured: () => Promise.resolve(configured) };

  beforeEach(() => {
    configured = false;
  });

  const views = (): DeviceViews => new DeviceViews(sockets, clock);
  const list = (): ListDevicesUseCase => new ListDevicesUseCase(devices, views(), readiness);
  const one = (): GetDeviceUseCase => new GetDeviceUseCase(devices, views());

  // S-27
  it('lists pending devices first, then by last access — S-27', async () => {
    devices.seed(
      anApprovedDevice({
        id: 'old',
        installId: 'i-old',
        at: new Date(registeredAt.getTime() - DAY),
      }),
      aRevokedDevice({ id: 'recent', installId: 'i-recent' }),
      aDevice({
        id: 'waiting',
        installId: 'i-waiting',
        at: new Date(registeredAt.getTime() - DAY),
      }),
    );

    const listed = await list().execute(deviceOwner);

    expect(listed.devices.map((view) => view.device.id)).toEqual(['waiting', 'recent', 'old']);
  });

  // S-28
  it('says when a pending registration stops being approvable — S-28', async () => {
    devices.seed(aDevice(), anApprovedDevice({ id: 'dev_2', installId: 'install-2' }));

    const listed = await list().execute(deviceOwner);

    expect(listed.devices[0]?.pendingExpiresAt).toEqual(
      new Date(registeredAt.getTime() + PENDING_DEVICE_TTL_MS),
    );
    expect(listed.devices[1]?.pendingExpiresAt).toBeNull();
  });

  // S-29, at the use case
  it('leaves out a pending registration past its deadline, even before the sweep', async () => {
    devices.seed(aDevice());
    clock.set(new Date(registeredAt.getTime() + 8 * DAY));

    expect((await list().execute(deviceOwner)).devices).toEqual([]);
    await expect(one().execute(deviceOwner, 'dev_1')).rejects.toThrow(DeviceNotFoundError);

    clock.set(new Date(registeredAt.getTime() + 6 * DAY));
    expect((await list().execute(deviceOwner)).devices).toHaveLength(1);
  });

  // S-24, at the use case
  it('says whether a push can go out at all', async () => {
    expect((await list().execute(deviceOwner)).pushConfigured).toBe(false);

    configured = true;

    expect((await list().execute(deviceOwner)).pushConfigured).toBe(true);
  });

  // S-19, at the view: connected is asked of memory
  it('says a device is connected while one of its sockets is open', async () => {
    devices.seed(anApprovedDevice());
    sockets.open.add('install-1');

    expect((await one().execute(deviceOwner, 'dev_1')).connected).toBe(true);

    sockets.open.clear();

    expect((await one().execute(deviceOwner, 'dev_1')).connected).toBe(false);
  });

  it('carries the verification code of the installation, and flags an inactive approved device', async () => {
    devices.seed(anApprovedDevice());
    clock.set(new Date(registeredAt.getTime() + INACTIVE_DEVICE_AFTER_MS + 60_000));

    const view = await one().execute(deviceOwner, 'dev_1');

    expect(view.verificationCode).toBe(verificationCodeOf('install-1'));
    expect(view.inactive).toBe(true);
  });

  // Plan 17, B-14 · S-68: thirty days and a minute is inactive, twenty-nine is not, pending never.
  it('flags inactive past thirty days by default, never before, never a pending one — S-68', () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const approved = anApprovedDevice();
    const pending = aDevice({ id: 'dev_2', installId: 'install-2' });

    clock.set(new Date(registeredAt.getTime() + 30 * DAY_MS + 60_000));
    expect(views().view(approved).inactive).toBe(true);
    expect(views().view(pending).inactive).toBe(false);

    clock.set(new Date(registeredAt.getTime() + 29 * DAY_MS));
    expect(views().view(approved).inactive).toBe(false);
  });

  // Plan 17, B-14: the threshold is the configuration's, not the constant's.
  it('flags inactive by the threshold it is configured with', () => {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const configuredViews = new DeviceViews(sockets, clock, 10 * DAY_MS);
    const approved = anApprovedDevice();

    clock.set(new Date(registeredAt.getTime() + 10 * DAY_MS + 60_000));
    expect(configuredViews.view(approved).inactive).toBe(true);
    expect(views().view(approved).inactive).toBe(false);
  });

  // S-31, S-32, at the use case
  it('answers NOT_FOUND for a device of somebody else, as for one that does not exist', async () => {
    devices.seed(anApprovedDevice({ userId: other }));

    await expect(one().execute(deviceOwner, 'dev_1')).rejects.toThrow(DeviceNotFoundError);
    await expect(one().execute(deviceOwner, 'nope')).rejects.toThrow(DeviceNotFoundError);
    expect((await list().execute(deviceOwner)).devices).toEqual([]);
  });
});
