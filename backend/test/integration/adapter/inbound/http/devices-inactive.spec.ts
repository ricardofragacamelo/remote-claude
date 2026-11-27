import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { DeviceExpiryJob } from '@infra/jobs/device-expiry.job';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/**
 * An approved device nobody opens (plan 17, B-14, D-09), against the real application: flagged after
 * the configured threshold, and revoked by the hourly sweep only when an operator switched that on.
 *
 * Two applications, one per configuration — the default (no revocation) and the switch on — because
 * the configuration is read once, when the module compiles.
 */
describe('the inactive device — plan 17, B-14', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let token: string;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    token = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    await identity.stop();
    await database.stop();
  });

  afterEach(() => {
    for (const socket of open.splice(0)) {
      socket.close();
    }
  });

  /** One application, with the device variables given, and helpers bound to it. */
  function suite(environment: Readonly<Record<string, string>>) {
    let harness: TestApp;

    const context = (): PersistenceContext =>
      harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT);
    const http = (): request.Agent => request(harness.app.getHttpServer());

    beforeAll(async () => {
      harness = await startTestApp(database.url, identity, undefined, undefined, environment);
    });

    afterAll(async () => {
      await harness.close();
    });

    beforeEach(async () => {
      await context().db.execute('DELETE FROM devices');
    });

    return {
      context,
      sweep: () => harness.app.get(DeviceExpiryJob).sweep(),
      /** An approved device, last seen `daysAgo` days ago. */
      async approvedSeen(installId: string, daysAgo: number): Promise<string> {
        const registered = await http()
          .post('/devices')
          .set('authorization', `Bearer ${token}`)
          .send({ installId, name: installId, platform: 'android', appVersion: '0.0.2+2' });
        const deviceId = String(registered.body.id);
        const recent = await identity.accessToken({ subject: SUBJECT, authTime: new Date() });
        await http()
          .post(`/devices/${deviceId}/approval`)
          .set('authorization', `Bearer ${recent}`)
          .send({});
        await context().db.execute(
          `UPDATE devices SET last_seen_at = now() - interval '${String(daysAgo)} days',
             registered_at = now() - interval '${String(daysAgo)} days' WHERE id = '${deviceId}'`,
        );
        return deviceId;
      },
      async read(deviceId: string): Promise<request.Response> {
        return http().get(`/devices/${deviceId}`).set('authorization', `Bearer ${token}`);
      },
      async phone(installId: string): Promise<TestSocket> {
        const socket = await TestSocket.open(harness.url);
        open.push(socket);
        socket.send(
          commandFrame('connection.authenticate', {
            token,
            locale: 'en',
            client: { kind: 'mobile', version: '0.0.0', installId },
          }),
        );
        await socket.next();
        return socket;
      },
    };
  }

  describe('as it ships: flagged after thirty days, never revoked', () => {
    const app = suite({});

    // S-68, at the edge
    it('reads inactive past thirty days, and not at twenty-nine — S-68', async () => {
      const old = await app.approvedSeen('i-old', 31);
      const recent = await app.approvedSeen('i-recent', 29);

      expect((await app.read(old)).body.inactive).toBe(true);
      expect((await app.read(recent)).body.inactive).toBe(false);
    });

    // S-69
    it('revokes nothing, however long the device sat — S-69', async () => {
      const deviceId = await app.approvedSeen('i-old', 400);

      await app.sweep();

      expect((await app.read(deviceId)).body).toMatchObject({ status: 'approved', inactive: true });
    });
  });

  describe('with the revocation switched on', () => {
    const app = suite({ RC_DEVICE_INACTIVE_REVOKE_DAYS: '7', RC_DEVICE_INACTIVE_AFTER_DAYS: '5' });

    it('flags by the threshold configured', async () => {
      const deviceId = await app.approvedSeen('i-1', 6);

      expect((await app.read(deviceId)).body.inactive).toBe(true);
    });

    // S-70
    it('revokes the inactive one, closes its socket, says why; twice is once — S-70', async () => {
      const inactive = await app.approvedSeen('i-inactive', 8);
      const active = await app.approvedSeen('i-active', 3);
      const socket = await app.phone('i-inactive');
      // The handshake moved the last access; the phone is left connected but unseen for 8 days.
      await app
        .context()
        .db.execute(
          `UPDATE devices SET last_seen_at = now() - interval '8 days' WHERE id = '${inactive}'`,
        );

      await app.sweep();
      await app.sweep();

      expect((await socket.closed()).code).toBe(4401);
      expect((await app.read(inactive)).body.status).toBe('revoked');
      expect((await app.read(active)).body.status).toBe('approved');
      const facts = await app
        .context()
        .db.execute(
          `SELECT details FROM audit_events WHERE subject_id = '${inactive}' AND kind = 'device.revoked'`,
        );
      expect(facts.rows).toEqual([{ details: { by: 'job', reason: 'inactive' } }]);
    });
  });
});
