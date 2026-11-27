import { writeFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';

import { PUSH_SENDER } from '@application/notification';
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
import { RecordingPushSender } from '../../../../support/fakes/recording-push';

/** The second account, used wherever the rule is about one user not reaching another's. */
const OTHER = 'auth|other';

/** An app that knows the `test` kind (plan 17, B-15) — and one from before it. */
const RECENT_APP = '0.0.2+2';
const OLD_APP = '0.0.1+1';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What plan 17's F1 adds to manage devices — the batch revocation (B-11), the test notification
 * (B-12), the device's history (B-13) and the recent login approving asks for (B-33) — against the
 * real application, PostgreSQL and the real push readiness; only the provider is a fixture.
 */
describe('managing devices — plan 17, F1', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let provider: RecordingPushSender;
  let token: string;
  let otherToken: string;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    provider = new RecordingPushSender();
    harness = await startTestApp(database.url, identity, (builder) =>
      builder.overrideProvider(PUSH_SENDER).useValue(provider),
    );
    // No `auth_time`: every call below but an approval works with a login of any age (S-138).
    token = await identity.accessToken({ subject: SUBJECT });
    otherToken = await identity.accessToken({ subject: OTHER });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    // `audit_events` is not cleaned, and cannot be — the assertions on it are scoped by subject.
    await context().db.execute('DELETE FROM devices');
    provider.sent.length = 0;
    provider.answer = () => 'delivered';
  });

  afterEach(() => {
    for (const socket of open.splice(0)) {
      socket.close();
    }
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());

  const context = (): PersistenceContext =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT);

  /** Registers an installation as the app does, and answers its id. */
  async function register(
    installId: string,
    options: { as?: string; appVersion?: string; pushToken?: string | null } = {},
  ): Promise<string> {
    const pushToken = options.pushToken === undefined ? `token-${installId}` : options.pushToken;
    const response = await http()
      .post('/devices')
      .set('authorization', `Bearer ${options.as ?? token}`)
      .send({
        installId,
        name: installId,
        platform: 'android',
        appVersion: options.appVersion ?? RECENT_APP,
        locale: 'pt-BR',
        ...(pushToken === null ? {} : { pushToken }),
      });

    expect(response.status).toBe(201);
    return String(response.body.id);
  }

  /** Approves from the browser with a login of now (D-12). */
  async function approve(deviceId: string, subject = SUBJECT): Promise<request.Response> {
    const recent = await identity.accessToken({ subject, authTime: new Date() });

    return http()
      .post(`/devices/${deviceId}/approval`)
      .set('authorization', `Bearer ${recent}`)
      .send({});
  }

  async function approved(installId: string, options: Parameters<typeof register>[1] = {}) {
    const deviceId = await register(installId, options);
    expect((await approve(deviceId, options.as === otherToken ? OTHER : SUBJECT)).status).toBe(200);
    return deviceId;
  }

  const revokeMany = (deviceIds: unknown, as = token): request.Test =>
    http().post('/devices/revocations').set('authorization', `Bearer ${as}`).send({ deviceIds });

  const testPush = (deviceId: string, as = token): request.Test =>
    http().post(`/devices/${deviceId}/test-push`).set('authorization', `Bearer ${as}`).send({});

  const history = (deviceId: string, query = '', as = token): request.Test =>
    http().get(`/devices/${deviceId}/history${query}`).set('authorization', `Bearer ${as}`);

  /** The kinds of the trail about one device, oldest first. */
  async function factsAbout(deviceId: string): Promise<{ kind: string; details: unknown }[]> {
    const rows = await context().db.execute(
      `SELECT kind, details FROM audit_events WHERE subject_id = '${deviceId}' ORDER BY seq`,
    );
    return rows.rows as { kind: string; details: unknown }[];
  }

  async function statusOf(deviceId: string): Promise<string | undefined> {
    const rows = await context().db.execute(`SELECT status FROM devices WHERE id = '${deviceId}'`);
    return rows.rows[0]?.['status'] as string | undefined;
  }

  /** A socket of `installId`, through the handshake, as the app connects. */
  async function phoneSocket(installId: string): Promise<TestSocket> {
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
  }

  describe('revoking several at once — B-11', () => {
    // S-40
    it('revokes three: three rows, three sockets closed with 4401, three lines — S-40', async () => {
      const ids = [await approved('i-1'), await approved('i-2'), await approved('i-3')];
      const sockets = [
        await phoneSocket('i-1'),
        await phoneSocket('i-2'),
        await phoneSocket('i-3'),
      ];

      const response = await revokeMany(ids);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        results: ids.map((deviceId) => ({ deviceId, outcome: 'revoked' })),
      });
      for (const socket of sockets) {
        expect((await socket.closed()).code).toBe(4401);
      }
      for (const deviceId of ids) {
        expect(await statusOf(deviceId)).toBe('revoked');
        expect((await factsAbout(deviceId)).map((fact) => fact.kind)).toEqual([
          'device.registered',
          'device.approved',
          'device.revoked',
        ]);
      }
    });

    // S-41
    it("answers 207 with somebody else's id not found, without saying it exists — S-41", async () => {
      const mine = await approved('i-mine');
      const theirs = await approved('i-theirs', { as: otherToken });

      const response = await revokeMany([mine, theirs, 'nope']);

      expect(response.status).toBe(207);
      expect(response.body.results).toEqual([
        { deviceId: mine, outcome: 'revoked' },
        {
          deviceId: theirs,
          outcome: 'notFound',
          error: { code: 'NOT_FOUND', messageKey: 'auth.error.deviceNotFound' },
        },
        expect.objectContaining({ deviceId: 'nope', outcome: 'notFound' }),
      ]);
      // Somebody else's and one that does not exist read the same.
      expect(response.body.results[1].error).toEqual(
        expect.objectContaining({ code: response.body.results[2].error.code }),
      );
      expect(await statusOf(theirs)).toBe('approved');
    });

    // S-42
    it.each([
      ['an empty batch', []],
      ['fifty-one ids', Array.from({ length: 51 }, (_, n) => `dev_${String(n)}`)],
      ['an id that is not text', [7]],
    ])('refuses %s whole, before revoking anything — S-42', async (_label, deviceIds) => {
      const deviceId = await approved('i-1');

      const response = await revokeMany(deviceIds);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
      expect(await statusOf(deviceId)).toBe('approved');
    });

    // S-42
    it('takes fifty — S-42', async () => {
      const deviceId = await approved('i-1');
      const fifty = [deviceId, ...Array.from({ length: 49 }, (_, n) => `nope_${String(n)}`)];

      const response = await revokeMany(fifty);

      expect(response.status).toBe(207);
      expect(response.body.results).toHaveLength(50);
      expect(await statusOf(deviceId)).toBe('revoked');
    });

    // S-43
    it('answers a revoked one unchanged, with no new line in the trail — S-43', async () => {
      const deviceId = await approved('i-1');
      await revokeMany([deviceId]);

      const again = await revokeMany([deviceId]);

      expect(again.status).toBe(200);
      expect(again.body.results).toEqual([{ deviceId, outcome: 'unchanged' }]);
      expect(
        (await factsAbout(deviceId)).filter((fact) => fact.kind === 'device.revoked'),
      ).toHaveLength(1);
    });

    // S-44
    it('refuses a pending one, and reopening the app does not bring it back — S-44', async () => {
      const deviceId = await register('i-pending');

      expect((await revokeMany([deviceId])).body.results).toEqual([
        { deviceId, outcome: 'revoked' },
      ]);

      const reopened = await http().post('/devices').set('authorization', `Bearer ${token}`).send({
        installId: 'i-pending',
        name: 'again',
        platform: 'android',
        appVersion: RECENT_APP,
      });

      expect(reopened.status).toBe(201);
      expect(reopened.body).toMatchObject({ id: deviceId, status: 'revoked' });
    });

    // S-45
    it('writes one line when two batches revoke the same device at once — S-45', async () => {
      const deviceId = await approved('i-1');

      const [first, second] = await Promise.all([revokeMany([deviceId]), revokeMany([deviceId])]);

      expect([first.body.results[0].outcome, second.body.results[0].outcome].sort()).toEqual([
        'revoked',
        'unchanged',
      ]);
      expect(
        (await factsAbout(deviceId)).filter((fact) => fact.kind === 'device.revoked'),
      ).toHaveLength(1);
    });

    // S-47: the trail refuses one item — a real refusal of the database, for that subject only.
    it('fails the item whose trail fails, keeps the ones before revoked, and goes on — S-47', async () => {
      const ids = [await approved('i-1'), await approved('i-2'), await approved('i-3')];
      await context().db.execute(`
        CREATE OR REPLACE FUNCTION refuse_one_device() RETURNS trigger AS $$
        BEGIN
          IF NEW.subject_id = '${String(ids[1])}' AND NEW.kind = 'device.revoked' THEN
            RAISE EXCEPTION 'the trail is unavailable for this one';
          END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql`);
      await context().db.execute(
        'CREATE TRIGGER refuse_one_device BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION refuse_one_device()',
      );

      try {
        const response = await revokeMany(ids);

        expect(response.status).toBe(207);
        expect(response.body.results).toEqual([
          { deviceId: ids[0], outcome: 'revoked' },
          {
            deviceId: ids[1],
            outcome: 'failed',
            error: { code: 'INTERNAL_ERROR', messageKey: 'common.error.unexpected' },
          },
          { deviceId: ids[2], outcome: 'revoked' },
        ]);
        expect(JSON.stringify(response.body)).not.toContain('unavailable for this one');
        expect(await statusOf(String(ids[0]))).toBe('revoked');
        expect(
          harness.log.withOp('device.revokeMany').filter((line) => line['level'] === 'error'),
        ).toHaveLength(1);
      } finally {
        await context().db.execute('DROP TRIGGER refuse_one_device ON audit_events');
        await context().db.execute('DROP FUNCTION refuse_one_device()');
      }
    });
  });

  describe('the test notification — B-12', () => {
    let credentials: string;

    beforeAll(() => {
      credentials = process.env['RC_PUSH_CREDENTIALS_FILE'] ?? '';
    });

    beforeEach(() => {
      writeFileSync(
        credentials,
        JSON.stringify({
          client_email: 'sender@example.test',
          private_key: 'not-a-real-key',
          token_uri: 'https://push.invalid/token',
        }),
      );
    });

    afterAll(() => {
      writeFileSync(credentials, 'not json');
    });

    // S-48
    it('sends one to an approved device with a token: 200, in its language, audited — S-48', async () => {
      const deviceId = await approved('i-1');
      provider.sent.length = 0;

      const response = await testPush(deviceId);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ outcome: 'delivered', at: expect.any(String) as unknown });
      expect(provider.kinds).toEqual(['test']);
      expect(provider.sent[0]?.target.locale.value).toBe('pt-BR');
      expect(provider.sent[0]?.tag).toBe(`test:${deviceId}`);
      expect((await factsAbout(deviceId)).at(-1)).toEqual({
        kind: 'device.pushTested',
        details: { outcome: 'delivered' },
      });
      const device = await http()
        .get(`/devices/${deviceId}`)
        .set('authorization', `Bearer ${token}`);
      expect(device.body.push.lastDelivery).toMatchObject({ outcome: 'delivered' });
    });

    // S-50
    it('refuses a pending or a revoked device with notApproved — S-50', async () => {
      const pending = await register('i-pending');
      const revoked = await approved('i-revoked');
      await revokeMany([revoked]);
      provider.sent.length = 0;

      for (const deviceId of [pending, revoked]) {
        const response = await testPush(deviceId);
        expect(response.status).toBe(409);
        expect(response.body.error).toMatchObject({
          code: 'DEVICE_NOT_REACHABLE',
          messageKey: 'devices.error.notReachable',
          params: { reason: 'notApproved' },
        });
      }
      expect(provider.sent).toEqual([]);
    });

    // S-51
    it('refuses a device with no token with noPushToken — S-51', async () => {
      const deviceId = await approved('i-1', { pushToken: null });

      const response = await testPush(deviceId);

      expect(response.status).toBe(409);
      expect(response.body.error.params).toEqual({ reason: 'noPushToken' });
    });

    // S-76: the app from before the kind is never sent one.
    it('refuses an app older than the one that knows the kind, and sends nothing — S-76', async () => {
      const deviceId = await approved('i-old', { appVersion: OLD_APP });
      provider.sent.length = 0;

      const response = await testPush(deviceId);

      expect(response.status).toBe(409);
      expect(response.body.error.params).toEqual({ reason: 'appTooOld' });
      expect(provider.sent).toEqual([]);
      expect((await factsAbout(deviceId)).map((fact) => fact.kind)).not.toContain(
        'device.pushTested',
      );
    });

    // S-52
    it('forgets a token the provider refused; the device stays approved — S-52', async () => {
      const deviceId = await approved('i-1');
      provider.answer = () => 'tokenRejected';

      const response = await testPush(deviceId);

      expect(response.status).toBe(409);
      expect(response.body.error.params).toEqual({ reason: 'tokenRejected' });
      const row = (
        await context().db.execute(
          `SELECT status, push_token, last_push_outcome FROM devices WHERE id = '${deviceId}'`,
        )
      ).rows[0];
      expect(row).toEqual({
        status: 'approved',
        push_token: null,
        last_push_outcome: 'tokenRejected',
      });
    });

    // S-53
    it.each(['failed', 'rejected'] as const)(
      'answers 502 when the provider %s, and records it — S-53',
      async (delivery) => {
        const deviceId = await approved('i-1');
        provider.answer = () => delivery;

        const response = await testPush(deviceId);

        expect(response.status).toBe(502);
        expect(response.body.error).toMatchObject({
          code: 'PUSH_PROVIDER_FAILED',
          params: { delivery },
        });
        const row = (
          await context().db.execute(
            `SELECT last_push_outcome FROM devices WHERE id = '${deviceId}'`,
          )
        ).rows[0];
        expect(row?.['last_push_outcome']).toBe(delivery);
      },
    );

    // S-54
    it('answers 503 with Retry-After when there is no credential, before anything — S-54', async () => {
      const deviceId = await approved('i-1');
      provider.sent.length = 0;
      writeFileSync(credentials, 'not json');

      const response = await testPush(deviceId);

      expect(response.status).toBe(503);
      expect(response.headers['retry-after']).toBeDefined();
      expect(response.body.error).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        messageKey: 'devices.error.pushNotConfigured',
      });
      expect(provider.sent).toEqual([]);
      expect(JSON.stringify(response.body)).not.toContain('sender@example.test');
    });

    // S-55
    it('answers 429 with Retry-After to a second test inside thirty seconds — S-55', async () => {
      const deviceId = await approved('i-1');
      expect((await testPush(deviceId)).status).toBe(200);

      const again = await testPush(deviceId);

      expect(again.status).toBe(429);
      expect(Number(again.headers['retry-after'])).toBeGreaterThan(0);
      expect(Number(again.headers['retry-after'])).toBeLessThanOrEqual(30);
      expect(again.body.error).toMatchObject({
        code: 'RATE_LIMITED',
        params: { scope: 'testPush' },
      });
    });

    // S-56
    it('sends one when two tests of the same device arrive together — S-56', async () => {
      const deviceId = await approved('i-1');
      provider.sent.length = 0;

      const statuses = (await Promise.all([testPush(deviceId), testPush(deviceId)])).map(
        (response) => response.status,
      );

      expect(statuses.sort()).toEqual([200, 429]);
      expect(provider.kinds).toEqual(['test']);
    });

    it("answers 404 for somebody else's device", async () => {
      const theirs = await approved('i-theirs', { as: otherToken });

      expect((await testPush(theirs)).status).toBe(404);
      expect((await testPush('nope')).status).toBe(404);
    });
  });

  describe("the device's history — B-13", () => {
    // S-61
    it('lists registered → approved → renamed → tested → revoked, in order — S-61', async () => {
      writeFileSync(
        process.env['RC_PUSH_CREDENTIALS_FILE'] ?? '',
        JSON.stringify({
          client_email: 'a@b.test',
          private_key: 'k',
          token_uri: 'https://push.invalid/t',
        }),
      );
      const deviceId = await approved('i-1');
      await http()
        .patch(`/devices/${deviceId}`)
        .set('authorization', `Bearer ${token}`)
        .send({ label: 'Work phone' });
      expect((await testPush(deviceId)).status).toBe(200);
      writeFileSync(process.env['RC_PUSH_CREDENTIALS_FILE'] ?? '', 'not json');
      await revokeMany([deviceId]);

      const response = await history(deviceId);

      expect(response.status).toBe(200);
      expect(response.body.events.map((event: { kind: string }) => event.kind)).toEqual([
        'device.registered',
        'device.approved',
        'device.renamed',
        'device.pushTested',
        'device.revoked',
      ]);
      expect(response.body).toMatchObject({ answers: [], nextCursor: null });
    });

    /** Writes a decision of the trail, answered from `deviceId` — or from nobody's device. */
    async function decision(seq: number, deviceId: string | null): Promise<void> {
      await context().db.execute(`
        INSERT INTO audit_entries (id, user_id, session_id, tool_use_id, tool_name, tool_kind, input,
          decision, request_id, auto, scope, resolved_by, resolved_from, resolved_by_device_id, at)
        VALUES ('ent_${String(seq)}_${String(Date.now())}', '${SUBJECT}', '01J0ABCDEFGHJKMNPQRSTVWXYZ',
          'tu-${String(seq)}-${String(Date.now())}', 'Bash', 'shell', '{"command":"ls"}', 'allowed',
          'req-${String(seq)}', false, 'once', '${SUBJECT}', '${deviceId === null ? 'web' : 'mobile'}',
          ${deviceId === null ? 'NULL' : `'${deviceId}'`}, now())`);
    }

    // S-62, S-63
    it('pages the answers given from it without skipping or repeating under a new one, and attributes no old one — S-62, S-63', async () => {
      const deviceId = await approved('i-1');
      await decision(1, deviceId);
      await decision(2, null);
      await decision(3, deviceId);
      await decision(4, deviceId);

      const first = await history(deviceId, '?limit=2');
      await decision(5, deviceId);
      const second = await history(deviceId, `?limit=2&cursor=${String(first.body.nextCursor)}`);

      const ids = [...first.body.answers, ...second.body.answers].map(
        (answer: { id: string }) => answer.id.split('_')[1],
      );
      expect(ids).toEqual(['4', '3', '1']);
      expect(second.body.nextCursor).toBeNull();
      expect(first.body.answers[0]).toMatchObject({
        toolName: 'Bash',
        kind: 'shell',
        decision: 'allowed',
      });
    });

    // S-64
    it("answers 404 for somebody else's device, as for one that does not exist — S-64", async () => {
      const theirs = await approved('i-theirs', { as: otherToken });

      expect((await history(theirs)).status).toBe(404);
      expect((await history('nope')).status).toBe(404);
      expect((await history(theirs, '', otherToken)).status).toBe(200);
    });

    // S-65
    it.each(['?cursor=abc', '?limit=0', '?limit=101'])(
      'refuses %s with 400 — S-65',
      async (query) => {
        const deviceId = await approved('i-1');

        const response = await history(deviceId, query);

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('INVALID_INPUT');
      },
    );

    // S-66
    it('answers 404 for a pending one past its deadline, swept or not, and keeps its facts — S-66', async () => {
      const deviceId = await register('i-forgotten');
      await context().db.execute(
        `UPDATE devices SET registered_at = now() - interval '8 days' WHERE id = '${deviceId}'`,
      );

      expect((await history(deviceId)).status).toBe(404);

      await harness.app.get(DeviceExpiryJob).sweep();

      expect((await history(deviceId)).status).toBe(404);
      expect((await factsAbout(deviceId)).map((fact) => fact.kind)).toEqual([
        'device.registered',
        'device.expired',
      ]);
    });
  });

  describe('a recent login to approve — B-33', () => {
    const at = (msAgo: number): Date => new Date(Date.now() - msAgo);

    const approveWith = async (
      deviceId: string,
      authTime: Date | null,
    ): Promise<request.Response> =>
      http()
        .post(`/devices/${deviceId}/approval`)
        .set(
          'authorization',
          `Bearer ${await identity.accessToken({ subject: SUBJECT, authTime })}`,
        )
        .send({});

    // S-133
    it('approves with a login inside the window — S-133', async () => {
      const deviceId = await register('i-1');

      const response = await approveWith(deviceId, at(60_000));

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('approved');
    });

    // S-134, S-135
    it.each([
      ['older than the window', at(10 * 60_000)],
      ['absent from the token', null],
    ])(
      'refuses a login %s with 401: the device stays pending, nothing in the trail — S-134, S-135',
      async (_label, authTime) => {
        const deviceId = await register('i-1');

        const response = await approveWith(deviceId, authTime);

        expect(response.status).toBe(401);
        expect(response.body.error).toMatchObject({
          code: 'STEP_UP_REQUIRED',
          messageKey: 'devices.error.stepUpRequired',
          params: { maxAgeSeconds: 300 },
        });
        expect(await statusOf(deviceId)).toBe('pending');
        expect((await factsAbout(deviceId)).map((fact) => fact.kind)).toEqual([
          'device.registered',
        ]);
      },
    );

    // S-138
    it('lets an old login revoke, refuse, revoke in a batch, rename and test — S-138', async () => {
      writeFileSync(
        process.env['RC_PUSH_CREDENTIALS_FILE'] ?? '',
        JSON.stringify({
          client_email: 'a@b.test',
          private_key: 'k',
          token_uri: 'https://push.invalid/t',
        }),
      );
      const old = await identity.accessToken({ subject: SUBJECT, authTime: at(DAY_MS) });
      const tested = await approved('i-tested');
      const revoked = await approved('i-revoked');
      const batched = await approved('i-batched');
      const refused = await register('i-refused');

      try {
        expect(
          (
            await http()
              .patch(`/devices/${tested}`)
              .set('authorization', `Bearer ${old}`)
              .send({ label: 'Mine' })
          ).status,
        ).toBe(200);
        expect((await testPush(tested, old)).status).toBe(200);
        expect(
          (
            await http()
              .delete(`/devices/${revoked}/approval`)
              .set('authorization', `Bearer ${old}`)
          ).status,
        ).toBe(200);
        expect(
          (
            await http()
              .delete(`/devices/${refused}/approval`)
              .set('authorization', `Bearer ${old}`)
          ).status,
        ).toBe(200);
        expect((await revokeMany([batched], old)).status).toBe(200);
      } finally {
        writeFileSync(process.env['RC_PUSH_CREDENTIALS_FILE'] ?? '', 'not json');
      }

      expect(await statusOf(revoked)).toBe('revoked');
      expect(await statusOf(refused)).toBe('revoked');
      expect(await statusOf(batched)).toBe('revoked');
    });
  });
});
