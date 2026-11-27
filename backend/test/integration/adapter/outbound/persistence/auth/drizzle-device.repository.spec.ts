import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleDeviceRepository } from '@adapter/outbound/persistence/auth/drizzle-device.repository';
import { Device, DeviceLabel, UserId } from '@domain/auth';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import {
  aDevice,
  anApprovedDevice,
  deviceOwner,
  registeredAt,
} from '../../../../../support/builders/device.builder';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

const other = UserId.create('auth|other');
const MINUTE = 60_000;
const WINDOW = 5 * MINUTE;

/** An instant `minutes` after the device was registered. */
const after = (minutes: number): Date => new Date(registeredAt.getTime() + minutes * MINUTE);

/**
 * `devices` against a real PostgreSQL, and above all plan 17's B-05: **no write puts back a status
 * it read**. Each race below is the real one — the read, then another request's revocation
 * committed, then this request's write — on two connections of a real pool. The entity proves
 * revoked is terminal in memory (plan 02, S-10); this is the only level that proves it in the
 * database.
 */
describe('DrizzleDeviceRepository', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  beforeEach(async () => {
    await connection.db.execute(sql`DELETE FROM "devices"`);
  });

  /** One request's repository. Two of them are two requests racing on the same table. */
  const repository = (): DrizzleDeviceRepository =>
    new DrizzleDeviceRepository(aPersistenceContext(connection.db));

  /** The row as it stands, read past every repository — what a test asserts the race left. */
  async function row(id = 'dev_1'): Promise<Record<string, unknown>> {
    const rows = await connection.pool.query(`SELECT * FROM "devices" WHERE "id" = $1`, [id]);
    return rows.rows[0] as Record<string, unknown>;
  }

  /** A device stored as it was, and read back by the request that is about to write. */
  async function readBack(device: Device): Promise<Device> {
    await repository().insert(device);
    const read = await repository().findById(device.userId, device.id);
    if (read === null) {
      throw new Error('the device just inserted is not there');
    }
    return read;
  }

  /** Another request revoking the device, committed, between this request's read and write. */
  async function revokedInBetween(read: Device): Promise<void> {
    expect(await repository().revoke(read.revoke(after(1)))).not.toBeNull();
  }

  const refreshOf = (device: Device, at: Date, pushToken: string | null = 'fresh-token') =>
    device.refresh({
      name: 'Pixel 9',
      platform: 'android',
      appVersion: '1.1.0',
      pushToken,
      locale: 'en',
      model: 'Pixel 9',
      osVersion: 'Android 15',
      notificationPermission: 'denied',
      at,
    });

  describe('the guard on the status (plan 17, B-05)', () => {
    // S-06
    it('keeps a revocation when the app reopens across it, and says so — S-06', async () => {
      const read = await readBack(anApprovedDevice());

      await revokedInBetween(read);
      const refreshed = await repository().refresh(refreshOf(read, after(2)));

      expect(refreshed?.status).toBe('revoked');
      expect(refreshed?.snapshot().name).toBe('Pixel 9');
      expect(await row()).toMatchObject({ status: 'revoked', name: 'Pixel 9' });
    });

    // S-07
    it('keeps the rotated token when a refusal of the old one lands after the rotation — S-07', async () => {
      const read = await readBack(anApprovedDevice({ pushToken: 'old-token' }));

      await repository().refresh(refreshOf(read, after(1), 'new-token'));
      const erased = await repository().forgetPushToken(deviceOwner, 'dev_1', 'old-token');

      expect(erased).toBe(false);
      expect(await row()).toMatchObject({ push_token: 'new-token', status: 'approved' });
    });

    // S-08
    it('erases a refused token across a revocation, and the device stays revoked — S-08', async () => {
      const read = await readBack(anApprovedDevice({ pushToken: 'old-token' }));

      await revokedInBetween(read);
      const erased = await repository().forgetPushToken(deviceOwner, 'dev_1', 'old-token');

      expect(erased).toBe(true);
      expect(await row()).toMatchObject({ push_token: null, status: 'revoked' });
    });

    // S-10
    it('refuses to approve a device revoked after the read: the statement matches nothing — S-10', async () => {
      const read = await readBack(aDevice());

      await revokedInBetween(read);
      const approved = await repository().approve(read.approve(after(2)));

      expect(approved).toBeNull();
      expect(await row()).toMatchObject({ status: 'revoked', approved_at: null });
    });

    // S-09: two transactions really interleaved — the revocation holds the row lock while the
    // approval waits on it, and the approval re-reads the committed row before deciding.
    it('ends revoked when an approval waits on an uncommitted revocation — S-09', async () => {
      const read = await readBack(aDevice());
      const revoking = await connection.pool.connect();

      try {
        await revoking.query('BEGIN');
        await revoking.query(
          `UPDATE "devices" SET "status" = 'revoked', "revoked_at" = $1 WHERE "id" = 'dev_1'`,
          [after(1)],
        );

        const approving = repository().approve(read.approve(after(2)));
        await revoking.query('COMMIT');

        expect(await approving).toBeNull();
      } finally {
        revoking.release();
      }

      expect(await row()).toMatchObject({ status: 'revoked' });
    });

    // S-09, the other order: the approval committed first; the revocation still wins, and the
    // state is the same either way.
    it('ends revoked when a revocation waits on an uncommitted approval — S-09', async () => {
      const read = await readBack(aDevice());
      const approving = await connection.pool.connect();

      try {
        await approving.query('BEGIN');
        await approving.query(
          `UPDATE "devices" SET "status" = 'approved', "approved_at" = $1 WHERE "id" = 'dev_1'`,
          [after(1)],
        );

        const revoking = repository().revoke(read.revoke(after(2)));
        await approving.query('COMMIT');

        expect((await revoking)?.status).toBe('revoked');
      } finally {
        approving.release();
      }

      expect(await row()).toMatchObject({ status: 'revoked' });
    });

    it('revokes once: a second revocation matches nothing and keeps the first instant', async () => {
      const read = await readBack(anApprovedDevice());

      expect((await repository().revoke(read.revoke(after(1))))?.status).toBe('revoked');
      expect(await repository().revoke(read.revoke(after(2)))).toBeNull();
      expect(await row()).toMatchObject({ revoked_at: after(1) });
    });

    it('approves a pending device, once', async () => {
      const read = await readBack(aDevice());

      expect((await repository().approve(read.approve(after(1))))?.status).toBe('approved');
      expect(await repository().approve(read.approve(after(2)))).toBeNull();
      expect(await row()).toMatchObject({ status: 'approved', approved_at: after(1) });
    });

    it('answers nothing for a write on a row that is gone, or is somebody else', async () => {
      const read = await readBack(aDevice());
      const theirs = Device.restore({ ...read.snapshot(), userId: other });

      expect(await repository().refresh(refreshOf(theirs, after(1)))).toBeNull();
      expect(await repository().relabel(theirs.rename(DeviceLabel.create('x')))).toBeNull();
      expect(await repository().forgetPushToken(other, 'dev_1', 'push-token-abcdef')).toBe(false);

      await connection.db.execute(sql`DELETE FROM "devices"`);

      expect(await repository().refresh(refreshOf(read, after(1)))).toBeNull();
      expect(await repository().approve(read.approve(after(1)))).toBeNull();
      expect(await repository().revoke(read.revoke(after(1)))).toBeNull();
    });

    it('inserts a registration once: a second insert of the same installation overwrites nothing', async () => {
      expect(await repository().insert(anApprovedDevice())).toBe(true);
      expect(await repository().insert(aDevice({ id: 'dev_2', name: 'Imposter' }))).toBe(false);

      expect(await row()).toMatchObject({ status: 'approved', name: 'Pixel 8' });
      expect(await row('dev_2')).toBeUndefined();
    });
  });

  describe('what the app reports (plan 17, B-06)', () => {
    it('writes the reported fields and never the label nor the last push', async () => {
      const read = await readBack(anApprovedDevice());
      await repository().relabel(read.rename(DeviceLabel.create('Work phone')));
      await repository().recordPushDelivery(deviceOwner, 'dev_1', {
        at: after(1),
        outcome: 'delivered',
      });

      const refreshed = await repository().refresh(refreshOf(read, after(2)));

      expect(refreshed?.snapshot()).toMatchObject({
        name: 'Pixel 9',
        label: 'Work phone',
        model: 'Pixel 9',
        osVersion: 'Android 15',
        notificationPermission: 'denied',
        lastPush: { at: after(1), outcome: 'delivered' },
        lastSeenAt: after(2),
      });
      expect(refreshed?.displayName).toBe('Work phone');
    });

    // S-18, at the registration: a launch whose request lands late does not move it back.
    it('never moves the last access backwards on a refresh', async () => {
      const read = await readBack(aDevice({ at: after(10) }));

      const refreshed = await repository().refresh(
        Device.restore({ ...refreshOf(read, after(3)).snapshot(), lastSeenAt: after(3) }),
      );

      expect(refreshed?.snapshot().lastSeenAt).toEqual(after(10));
    });

    it('writes the label alone, and takes it away with null', async () => {
      const read = await readBack(aDevice());

      const labelled = await repository().relabel(read.rename(DeviceLabel.create('Work phone')));
      expect(labelled?.snapshot()).toMatchObject({ label: 'Work phone', name: 'Pixel 8' });

      const cleared = await repository().relabel(read.clearLabel());
      expect(cleared?.snapshot().label).toBeNull();
      expect(await row()).toMatchObject({ label: null, status: 'pending' });
    });
  });

  describe('the last access (plan 17, B-07)', () => {
    // S-15
    it('moves the last access of a device when it shows up — S-15', async () => {
      await repository().insert(anApprovedDevice());

      expect(await repository().touch(deviceOwner, 'install-1', after(6), WINDOW)).toBe(true);
      expect(await row()).toMatchObject({ last_seen_at: after(6) });
    });

    // S-16
    it('writes once inside the window, and again on the first touch after it — S-16', async () => {
      await repository().insert(anApprovedDevice());

      expect(await repository().touch(deviceOwner, 'install-1', after(6), WINDOW)).toBe(true);
      expect(await repository().touch(deviceOwner, 'install-1', after(8), WINDOW)).toBe(false);
      expect(await repository().touch(deviceOwner, 'install-1', after(11), WINDOW)).toBe(false);
      expect(await row()).toMatchObject({ last_seen_at: after(6) });

      expect(await repository().touch(deviceOwner, 'install-1', after(11.001), WINDOW)).toBe(true);
      expect(await row()).toMatchObject({ last_seen_at: after(11.001) });
    });

    // S-18
    it('never moves backwards when two touches land out of order — S-18', async () => {
      await repository().insert(anApprovedDevice());

      await repository().touch(deviceOwner, 'install-1', after(30), WINDOW);
      expect(await repository().touch(deviceOwner, 'install-1', after(20), WINDOW)).toBe(false);

      expect(await row()).toMatchObject({ last_seen_at: after(30) });
    });

    // S-17, at the statement: a revocation between the handshake and the write touches nothing.
    it('touches nothing on a revoked device, an unknown one, or one of somebody else — S-17', async () => {
      const read = await readBack(anApprovedDevice());
      await revokedInBetween(read);

      expect(await repository().touch(deviceOwner, 'install-1', after(60), WINDOW)).toBe(false);
      expect(await repository().touch(deviceOwner, 'install-nope', after(60), WINDOW)).toBe(false);
      expect(await repository().touch(other, 'install-1', after(60), WINDOW)).toBe(false);
      expect(await row()).toMatchObject({ last_seen_at: registeredAt, status: 'revoked' });
    });
  });

  describe('the last push (plan 17, B-08)', () => {
    // S-21
    it('records the outcome and its instant on that device, and on that one only — S-21', async () => {
      await repository().insert(anApprovedDevice());
      await repository().insert(anApprovedDevice({ id: 'dev_2', installId: 'install-2' }));

      expect(
        await repository().recordPushDelivery(deviceOwner, 'dev_1', {
          at: after(1),
          outcome: 'delivered',
        }),
      ).toBe(true);

      expect(await row()).toMatchObject({ last_push_at: after(1), last_push_outcome: 'delivered' });
      expect(await row('dev_2')).toMatchObject({ last_push_at: null, last_push_outcome: null });
    });

    it('keeps the newer outcome when an older one lands after it', async () => {
      await repository().insert(anApprovedDevice());
      await repository().recordPushDelivery(deviceOwner, 'dev_1', {
        at: after(5),
        outcome: 'delivered',
      });

      expect(
        await repository().recordPushDelivery(deviceOwner, 'dev_1', {
          at: after(4),
          outcome: 'failed',
        }),
      ).toBe(false);
      expect(await row()).toMatchObject({ last_push_outcome: 'delivered' });
    });

    // S-25
    it('neither fails nor revives a device revoked or gone in the meantime — S-25', async () => {
      const read = await readBack(anApprovedDevice());
      await revokedInBetween(read);

      expect(
        await repository().recordPushDelivery(deviceOwner, 'dev_1', {
          at: after(2),
          outcome: 'tokenRejected',
        }),
      ).toBe(true);
      expect(await row()).toMatchObject({ status: 'revoked', last_push_outcome: 'tokenRejected' });

      expect(
        await repository().recordPushDelivery(deviceOwner, 'dev_gone', {
          at: after(2),
          outcome: 'failed',
        }),
      ).toBe(false);
    });
  });

  it('reads the devices of one user most recently seen first, and the approved ones apart', async () => {
    await repository().insert(anApprovedDevice({ at: after(1) }));
    await repository().insert(aDevice({ id: 'dev_2', installId: 'install-2', at: after(5) }));
    await repository().insert(aDevice({ id: 'dev_3', installId: 'install-3', userId: other }));

    expect((await repository().findByUser(deviceOwner)).map((device) => device.id)).toEqual([
      'dev_2',
      'dev_1',
    ]);
    expect((await repository().findApprovedByUser(deviceOwner)).map((device) => device.id)).toEqual(
      ['dev_1'],
    );
    expect((await repository().findByInstallId(other, 'install-3'))?.id).toBe('dev_3');
  });

  it('removes only pending registrations older than the cutoff, and says which', async () => {
    await repository().insert(aDevice());
    await repository().insert(anApprovedDevice({ id: 'dev_2', installId: 'install-2' }));

    const removed = await repository().deleteExpiredPending(after(1));

    expect(removed.map((device) => device.id)).toEqual(['dev_1']);
    expect(await repository().deleteExpiredPending(after(1))).toEqual([]);
  });

  // Plan 17, B-14: the sweep's question — every user's approved devices unseen since the cutoff.
  it('finds the approved devices of every user last seen before the cutoff, and nothing else', async () => {
    await repository().insert(anApprovedDevice({ at: after(1) }));
    await repository().insert(
      anApprovedDevice({ id: 'dev_2', installId: 'install-2', userId: other, at: after(2) }),
    );
    await repository().insert(
      anApprovedDevice({ id: 'dev_3', installId: 'install-3', at: after(10) }),
    );
    await repository().insert(aDevice({ id: 'dev_4', installId: 'install-4', at: after(1) }));

    const unseen = await repository().findApprovedUnseenSince(after(5));

    expect(unseen.map((device) => device.id).sort()).toEqual(['dev_1', 'dev_2']);
    expect(await repository().findApprovedUnseenSince(after(1))).toEqual([]);
  });
});
