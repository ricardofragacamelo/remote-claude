import { beforeEach, describe, expect, it } from 'vitest';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  everyDeviceRevoked,
  INACTIVE_REVOCATION_CAUSE,
  RevokeDeviceUseCase,
  RevokeDevicesUseCase,
  RevokeInactiveDevicesUseCase,
} from '@application/auth';
import type { DeviceConnections, DeviceContext, DeviceRevocationResult } from '@application/auth';
import { DeviceNotFoundError, UserId } from '@domain/auth';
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

const DAY_MS = 24 * 60 * 60 * 1000;
const other = UserId.create('auth|other');

/** The sockets each revocation closed, in order. */
class ClosedSockets implements DeviceConnections {
  readonly closed: string[] = [];

  closeForDevice(_userId: UserIdType, installId: string): number {
    this.closed.push(installId);
    return 1;
  }

  countForDevice(): number {
    return 0;
  }
}

let devices: InMemoryDeviceRepository;
let events: RecordingAuditEvents;
let sockets: ClosedSockets;
let clock: FixedClock;

const context = (): DeviceContext => ({
  devices,
  trail: new RecordAuditEventUseCase(events, new SequentialIds()),
  clock,
});

const revoke = (): RevokeDeviceUseCase => new RevokeDeviceUseCase(context(), sockets);

beforeEach(() => {
  devices = new InMemoryDeviceRepository();
  events = new RecordingAuditEvents();
  sockets = new ClosedSockets();
  clock = new FixedClock(new Date(registeredAt.getTime() + 60_000));
});

/** Three approved devices of the owner: `dev_1`…`dev_3`. */
function threeApproved(): void {
  devices.seed(
    ...[1, 2, 3].map((n) =>
      anApprovedDevice({ id: `dev_${String(n)}`, installId: `install-${String(n)}` }),
    ),
  );
}

/** The outcomes of a batch, by id — the assertion most of these want. */
const outcomes = (results: readonly DeviceRevocationResult[]): Record<string, string> =>
  Object.fromEntries(results.map((result) => [result.deviceId, result.outcome]));

describe('RevokeDevicesUseCase — plan 17, B-11', () => {
  const batch = (): RevokeDevicesUseCase => new RevokeDevicesUseCase(revoke());

  // S-40
  it('revokes each one: the row, its sockets, its line in the trail — S-40', async () => {
    threeApproved();

    const results = await batch().execute(deviceOwner, ['dev_1', 'dev_2', 'dev_3']);

    expect(outcomes(results)).toEqual({ dev_1: 'revoked', dev_2: 'revoked', dev_3: 'revoked' });
    expect(results.every((result) => result.error === null)).toBe(true);
    expect([...devices.rows.values()].map((device) => device.status)).toEqual([
      'revoked',
      'revoked',
      'revoked',
    ]);
    expect(sockets.closed).toEqual(['install-1', 'install-2', 'install-3']);
    expect(events.kinds).toEqual(['device.revoked', 'device.revoked', 'device.revoked']);
    expect(everyDeviceRevoked(results)).toBe(true);
  });

  // S-41
  it("answers somebody else's id as not found, and revokes the rest — S-41", async () => {
    threeApproved();
    devices.seed(anApprovedDevice({ id: 'theirs', userId: other, installId: 'install-x' }));

    const results = await batch().execute(deviceOwner, ['dev_1', 'theirs', 'nope']);

    expect(outcomes(results)).toEqual({ dev_1: 'revoked', theirs: 'notFound', nope: 'notFound' });
    expect(results[1]?.error).toBeInstanceOf(DeviceNotFoundError);
    expect((await devices.findById(other, 'theirs'))?.status).toBe('approved');
    expect(everyDeviceRevoked(results)).toBe(false);
  });

  // S-43
  it('answers a revoked one unchanged: no new line, the socket closed anyway — S-43', async () => {
    devices.seed(aRevokedDevice());

    const results = await batch().execute(deviceOwner, ['dev_1']);

    expect(outcomes(results)).toEqual({ dev_1: 'unchanged' });
    expect(events.kinds).toEqual([]);
    expect(sockets.closed).toEqual(['install-1']);
    expect(everyDeviceRevoked(results)).toBe(true);
  });

  // S-44
  it('refuses a pending one by revoking it — S-44', async () => {
    devices.seed(aDevice());

    expect(outcomes(await batch().execute(deviceOwner, ['dev_1']))).toEqual({ dev_1: 'revoked' });
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('revoked');
  });

  // S-46
  it('treats an id given twice once — S-46', async () => {
    threeApproved();

    const results = await batch().execute(deviceOwner, ['dev_2', 'dev_1', 'dev_2', 'dev_2']);

    expect(results.map((result) => result.deviceId)).toEqual(['dev_2', 'dev_1']);
    expect(events.kinds).toEqual(['device.revoked', 'device.revoked']);
  });

  // S-47
  it('fails the item whose trail fails, keeps the ones before, and goes on — S-47', async () => {
    threeApproved();
    const unavailable = new Error('the trail is away');
    events.failAt = { attempt: 1, error: unavailable };

    const results = await batch().execute(deviceOwner, ['dev_1', 'dev_2', 'dev_3']);

    expect(outcomes(results)).toEqual({ dev_1: 'revoked', dev_2: 'failed', dev_3: 'revoked' });
    expect(results[1]?.error).toBe(unavailable);
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('revoked');
    expect(everyDeviceRevoked(results)).toBe(false);
  });

  // S-45, in memory: two batches crossing write one line between them.
  it('writes one line when two batches revoke the same device at once — S-45', async () => {
    threeApproved();

    const [first, second] = await Promise.all([
      batch().execute(deviceOwner, ['dev_1']),
      batch().execute(deviceOwner, ['dev_1']),
    ]);

    expect([first[0]?.outcome, second[0]?.outcome].sort()).toEqual(['revoked', 'unchanged']);
    expect(events.kinds).toEqual(['device.revoked']);
  });
});

describe('RevokeDeviceUseCase.revocation — the cause in the trail', () => {
  it('writes why, when it was not a person, beside the fact', async () => {
    devices.seed(anApprovedDevice());

    const revocation = await revoke().revocation(deviceOwner, 'dev_1', INACTIVE_REVOCATION_CAUSE);

    expect(revocation.revoked).toBe(true);
    expect(events.appended[0]?.details).toEqual({ by: 'job', reason: 'inactive' });
  });

  it('writes no details for a person, as every revocation did before', async () => {
    devices.seed(anApprovedDevice());

    await revoke().revocation(deviceOwner, 'dev_1');

    expect(events.appended[0]?.details).toBeNull();
  });
});

describe('RevokeInactiveDevicesUseCase — plan 17, B-14', () => {
  const sweep = (revokeAfterMs: number | null): RevokeInactiveDevicesUseCase =>
    new RevokeInactiveDevicesUseCase(context(), revoke(), revokeAfterMs);

  // S-69
  it('revokes nothing, and asks nothing, when it is not configured — S-69', async () => {
    devices.seed(anApprovedDevice());
    clock.set(new Date(registeredAt.getTime() + 400 * DAY_MS));

    expect(await sweep(null).execute()).toBe(0);
    expect((await devices.findById(deviceOwner, 'dev_1'))?.status).toBe('approved');
  });

  // S-70
  it('revokes an approved device unseen past the threshold, with the cause; twice is once — S-70', async () => {
    devices.seed(
      anApprovedDevice({ id: 'dev_old' }),
      anApprovedDevice({
        id: 'dev_seen',
        installId: 'install-seen',
        at: new Date(registeredAt.getTime() + 5 * DAY_MS),
      }),
      aDevice({ id: 'dev_pending', installId: 'install-pending' }),
    );
    clock.set(new Date(registeredAt.getTime() + 8 * DAY_MS));

    expect(await sweep(7 * DAY_MS).execute()).toBe(1);
    expect(await sweep(7 * DAY_MS).execute()).toBe(0);

    expect((await devices.findById(deviceOwner, 'dev_old'))?.status).toBe('revoked');
    expect((await devices.findById(deviceOwner, 'dev_seen'))?.status).toBe('approved');
    expect((await devices.findById(deviceOwner, 'dev_pending'))?.status).toBe('pending');
    expect(sockets.closed).toEqual(['install-1']);
    expect(events.appended.map((event) => [event.kind, event.details])).toEqual([
      ['device.revoked', { by: 'job', reason: 'inactive' }],
    ]);
  });

  it('counts only what this run revoked, when another revoked it in the meantime', async () => {
    devices.seed(anApprovedDevice());
    clock.set(new Date(registeredAt.getTime() + 8 * DAY_MS));
    devices.before('revoke', () => {
      devices.seed(aRevokedDevice());
    });

    expect(await sweep(7 * DAY_MS).execute()).toBe(0);
    expect(events.kinds).toEqual([]);
  });
});
