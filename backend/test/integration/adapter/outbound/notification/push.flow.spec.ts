import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Envelope } from '@remote-claude/contracts';

import { PUSH_SENDER, PushDispatcher } from '@application/notification';
import type { PushMessage } from '@domain/notification';
import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { waitFor } from '../../../../support/app/wait-for';
import { RecordingPushSender } from '../../../../support/fakes/recording-push';

/**
 * Short, because one scenario here is about the deadline withdrawing a notification — but not so
 * short it races the first retry's own ~800-1200ms jittered delay (`PUSH_RETRY`): S-47/S-50/S-51
 * need that retry to land well before this deadline fires, with real margin under a loaded suite.
 */
const TIMEOUT_MS = 3_000;

/**
 * A question reaching a phone, and being taken back, through the real container.
 *
 * Everything between the `canUseTool` bridge and the provider is the shipped code: the internal
 * bus, the two listeners, the use case, the registry, the device repository and PostgreSQL. Only
 * the provider itself is a fixture — which is the same shape as every other outbound integration
 * in this suite, and the only part `02 · F1` says is somebody else's to set up.
 */
/** A question that went out to a device, and the session it belongs to. */
interface Asked {
  readonly socket: TestSocket;
  readonly sessionId: string;
  readonly requestId: string;
}

describe('a question reaching a phone', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let provider: RecordingPushSender;
  let root: string;
  const open: TestSocket[] = [];
  const started: { socket: TestSocket; sessionId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    provider = new RecordingPushSender();

    const allowlist = writeTestAllowlist([SUBJECT]);
    root = allowlist.root;

    const scripted = scriptedSdk({ fixture: 'tool-turn' });

    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder
          .overrideProvider(QUERY_FACTORY)
          .useValue(scripted.createQuery)
          .overrideProvider(PUSH_SENDER)
          .useValue(provider),
      allowlist,
      { RC_PERMISSION_TIMEOUT_MS: String(TIMEOUT_MS) },
    );
  });

  afterEach(async () => {
    const closing = started.map(({ sessionId }) => sessionId);

    for (const { socket, sessionId } of started.splice(0)) {
      if (!socket.isOpen) {
        continue;
      }

      // Attached again first, and not out of tidiness: every socket here detached to make the
      // push happen, and a close nobody waits for lets the previous session go on asking while
      // the next test is counting what was sent.
      socket.send(commandFrame('session.attach', { sessionId }));
      await until(socket, 'session.attached').catch(() => undefined);

      socket.send(commandFrame('session.close', { sessionId }));
      await until(socket, 'session.closed').catch(() => undefined);
    }

    for (const socket of open.splice(0)) {
      socket.close();
    }

    await settlePushesOfThisTest(closing);

    provider.sent.length = 0;
    await context().db.execute('DELETE FROM devices');
    await context().db.execute('DELETE FROM permission_requests');
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  /**
   * Waits until nothing this test set off can still reach the provider — the isolation the shared
   * provider and the shared dispatcher need, because both are one object for the whole suite.
   *
   * Two things outlive a test without it, both measured (plan 17, F1 — S-50 failed 1 run in 3):
   *
   * - **the withdrawal of a session closed above.** Closing settles its question, and the
   *   withdrawal goes out on the internal bus after `session.closed` has already been read — so it
   *   landed in the next test's `provider.sent`;
   * - **a retry armed by a provider told to fail.** A withdrawal is never stopped (it is the last
   *   word), so when S-23's provider fails everything and this hook is slower than the first retry
   *   delay — the outcome written per attempt since plan 17, B-08, made each attempt longer — the
   *   next retry stays armed for seconds, and `PushDispatcher.pending`, which counts every request,
   *   read it as S-50's.
   *
   * So: every question announced in this test is waited until its withdrawal was handed over, the
   * provider goes back to delivering, and every armed retry is waited out — which, delivering, ends
   * at its next attempt.
   */
  async function settlePushesOfThisTest(sessionIds: readonly string[]): Promise<void> {
    const unwithdrawn = (): string[] =>
      sessionIds.filter((sessionId) => {
        const kinds = sentFor(sessionId).map((message) => message.kind);
        return kinds.includes('permissionRequested') && !kinds.includes('permissionResolved');
      });

    await waitFor(
      'every announced question of this test to be withdrawn',
      () => Promise.resolve(unwithdrawn()),
      (left) => left.length === 0,
      5_000,
    );

    provider.answer = () => 'delivered';
    provider.held = null;

    await waitFor(
      'every retry this test armed to be spent',
      () => Promise.resolve(harness.app.get(PushDispatcher).pending),
      (pending) => pending === 0,
      8_000,
    );
  }

  const http = (): request.Agent => request(harness.app.getHttpServer());

  const context = (): PersistenceContext =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT);

  /** An approved device with a push token, registered over HTTP exactly as the app does. */
  async function approvedDevice(installId: string, pushToken: string | null): Promise<string> {
    // A login of now: approving asks for a recent one (plan 17, D-12).
    const token = await identity.accessToken({ subject: SUBJECT, authTime: new Date() });
    const registered = await http()
      .post('/devices')
      .set('authorization', `Bearer ${token}`)
      .send({
        installId,
        name: installId,
        platform: 'android',
        appVersion: '1.0.0',
        ...(pushToken === null ? {} : { pushToken }),
      });

    await http()
      .post(`/devices/${String(registered.body.id)}/approval`)
      .set('authorization', `Bearer ${token}`)
      .send({});

    return String(registered.body.id);
  }

  async function connect(installId?: string): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);

    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject: SUBJECT }),
        locale: 'en',
        client:
          installId === undefined
            ? { kind: 'web', version: '0.0.0' }
            : { kind: 'mobile', version: '0.0.0', installId },
      }),
    );
    await socket.next();

    return socket;
  }

  /**
   * What went out about **this** session.
   *
   * The provider is one object for the whole suite and the scripted run keeps going until its
   * session is closed, so a bare `provider.sent` is a shared counter: the previous scenario's
   * second question lands in the next scenario's assertion. Scoping by session is what makes each
   * case about its own.
   */
  const sentFor = (sessionId: string): PushMessage[] =>
    provider.sent.filter((message) => message.reference?.sessionId === sessionId);

  async function until(socket: TestSocket, type: string, limit = 400): Promise<Envelope> {
    const seen: string[] = [];

    for (let taken = 0; taken < limit; taken += 1) {
      const frame = await socket.next();
      seen.push(frame.type);

      if (frame.type === type) {
        return frame;
      }
    }

    throw new Error(`no ${type} in: ${seen.join(', ')}`);
  }

  /**
   * Opens a session and prompts it, then **stops watching** before the question is asked.
   *
   * Detaching is the whole point: the push exists for whoever is not looking, and a suite that
   * left the socket attached would be testing the branch that sends nothing.
   */
  async function askedWithNobodyWatching(): Promise<Asked> {
    const socket = await connect();
    socket.send(commandFrame('session.start', { workspacePath: root }));
    await socket.next();

    const sessionId = String((await until(socket, 'session.started')).payload?.['sessionId']);
    started.push({ socket, sessionId });

    socket.send(commandFrame('session.detach', { sessionId }));
    await socket.next();

    socket.send(commandFrame('session.prompt', { sessionId, text: 'do the work' }));

    const sent = await waitFor(
      'the question to reach a device',
      () => Promise.resolve(sentFor(sessionId)),
      (messages) => messages.length > 0,
    );

    return { socket, sessionId, requestId: String(sent[0]?.reference?.requestId) };
  }

  /**
   * Comes back to the session, the way somebody who walked away does.
   *
   * Answering requires watching — that is the `PERMISSION_NOT_OWNED` rule of the plan before this
   * one — so a test that detached to make the push happen has to attach again to answer.
   */
  async function watchAgain(asked: Asked): Promise<void> {
    asked.socket.send(commandFrame('session.attach', { sessionId: asked.sessionId }));
    await until(asked.socket, 'session.attached');
  }

  // S-15
  it('sends when nobody is watching that session — S-15', async () => {
    await approvedDevice('install-1', 'token-one');

    const asked = await askedWithNobodyWatching();

    expect(sentFor(asked.sessionId).map((message) => message.kind)).toEqual([
      'permissionRequested',
    ]);
    expect(sentFor(asked.sessionId)[0]?.target.token).toBe('token-one');
  });

  // S-16
  it('sends nothing while a socket is attached to that session — S-16', async () => {
    await approvedDevice('install-1', 'token-one');

    const socket = await connect();
    socket.send(commandFrame('session.start', { workspacePath: root }));
    await socket.next();
    const sessionId = String((await until(socket, 'session.started')).payload?.['sessionId']);
    started.push({ socket, sessionId });

    socket.send(commandFrame('session.prompt', { sessionId, text: 'do the work' }));
    await until(socket, 'permission.requested');

    expect(sentFor(sessionId)).toEqual([]);
  });

  // S-17: the payload goes out rendered, in the language the device registered.
  it('renders the payload in the language of the device — S-17', async () => {
    await approvedDevice('install-1', 'token-one');

    const asked = await askedWithNobodyWatching();

    expect(sentFor(asked.sessionId)[0]?.target.locale.value).toBe('en');
  });

  // S-25
  it('reaches every approved device of the user — S-25', async () => {
    await approvedDevice('install-1', 'token-one');
    await approvedDevice('install-2', 'token-two');

    const asked = await askedWithNobodyWatching();

    const tokens = await waitFor(
      'both devices to be reached',
      () => Promise.resolve(sentFor(asked.sessionId).map((message) => message.target.token)),
      (sent) => sent.length === 2,
    );

    expect([...tokens].sort()).toEqual(['token-one', 'token-two']);
  });

  it('skips a device with no token, and still reaches the one that has one', async () => {
    await approvedDevice('install-1', null);
    await approvedDevice('install-2', 'token-two');

    const asked = await askedWithNobodyWatching();

    expect(sentFor(asked.sessionId).map((message) => message.target.token)).toEqual(['token-two']);
  });

  it('sends nothing to a device nobody approved', async () => {
    const token = await identity.accessToken({ subject: SUBJECT });
    await http().post('/devices').set('authorization', `Bearer ${token}`).send({
      installId: 'install-1',
      name: 'Waiting',
      platform: 'android',
      appVersion: '1.0.0',
      pushToken: 'token-one',
    });

    const socket = await connect();
    socket.send(commandFrame('session.start', { workspacePath: root }));
    await socket.next();
    const sessionId = String((await until(socket, 'session.started')).payload?.['sessionId']);
    started.push({ socket, sessionId });
    socket.send(commandFrame('session.detach', { sessionId }));
    await socket.next();
    socket.send(commandFrame('session.prompt', { sessionId, text: 'do the work' }));

    // The question has to have been asked before "nothing was sent" means anything. The row is
    // written before anybody is told, so it is the fact to wait on.
    await waitFor(
      'the question to be recorded',
      async () =>
        (
          await context().db.execute(
            `SELECT id FROM permission_requests WHERE session_id = '${sessionId}'`,
          )
        ).rows.length,
      (rows) => rows > 0,
    );

    expect(sentFor(sessionId)).toEqual([]);
  });

  // S-21
  it('withdraws the notification once somebody answers — S-21', async () => {
    await approvedDevice('install-1', 'token-one');
    const asked = await askedWithNobodyWatching();
    await watchAgain(asked);
    const requestId = asked.requestId;

    asked.socket.send({
      ...commandFrame('permission.resolve', { requestId, decision: 'allow' }),
      kind: 'response',
    });

    const sent = await waitFor(
      'the notification to be withdrawn',
      () => Promise.resolve(sentFor(asked.sessionId)),
      (messages) => messages.some((message) => message.kind === 'permissionResolved'),
    );

    expect(sent.at(-1)?.tag).toBe(requestId);
  });

  // S-22: the deadline is an ending like any other.
  it('withdraws the notification when the deadline refuses — S-22', async () => {
    await approvedDevice('install-1', 'token-one');
    const asked = await askedWithNobodyWatching();

    await waitFor(
      'the deadline to withdraw the notification',
      () => Promise.resolve(sentFor(asked.sessionId).map((message) => message.kind)),
      (kinds) => kinds.includes('permissionResolved'),
      5_000,
    );
  });

  // S-23: the request is still valid in the browser, and the deadline still decides.
  it('a provider that fails does not touch the permission — S-23', async () => {
    await approvedDevice('install-1', 'token-one');
    provider.answer = () => 'failed';

    const asked = await askedWithNobodyWatching();
    await watchAgain(asked);

    asked.socket.send({
      ...commandFrame('permission.resolve', { requestId: asked.requestId, decision: 'allow' }),
      kind: 'response',
    });

    expect((await until(asked.socket, 'permission.resolved')).payload).toMatchObject({
      decision: 'allow',
    });
  });

  // S-61
  it('erases a token the provider refused, and the device stays approved — S-61', async () => {
    const deviceId = await approvedDevice('install-1', 'token-one');
    provider.answer = () => 'tokenRejected';

    await askedWithNobodyWatching();

    await waitFor(
      'the refused token to be erased',
      async () => {
        const rows = await context().db.execute(
          `SELECT push_token, status FROM devices WHERE id = '${deviceId}'`,
        );
        return rows.rows[0];
      },
      (row) => row?.['push_token'] === null,
    );

    const rows = await context().db.execute(`SELECT status FROM devices WHERE id = '${deviceId}'`);
    expect(rows.rows[0]?.['status']).toBe('approved');
  });

  describe('trying again — plan 05, B-25', () => {
    /** The provider fails the first announcement it is handed, and delivers everything else. */
    function failTheFirstAnnouncement(): void {
      let announcements = 0;
      provider.answer = (message) => {
        if (message.kind !== 'permissionRequested') {
          return 'delivered';
        }
        announcements += 1;
        return announcements === 1 ? 'failed' : 'delivered';
      };
    }

    it('delivers on the next attempt when the provider failed the first — S-47', async () => {
      await approvedDevice('install-1', 'token-one');
      failTheFirstAnnouncement();

      const asked = await askedWithNobodyWatching();

      const sent = await waitFor(
        'the retry to reach the device',
        () => Promise.resolve(sentFor(asked.sessionId)),
        (messages) => messages.length >= 2,
        5_000,
      );
      expect(sent.map((message) => message.tag)).toEqual([asked.requestId, asked.requestId]);
    });

    it('cancels the retry waiting when somebody answers first — S-50', async () => {
      await approvedDevice('install-1', 'token-one');
      failTheFirstAnnouncement();
      const asked = await askedWithNobodyWatching();
      await watchAgain(asked);

      asked.socket.send({
        ...commandFrame('permission.resolve', { requestId: asked.requestId, decision: 'allow' }),
        kind: 'response',
      });

      await waitFor(
        'the notification to be withdrawn',
        () => Promise.resolve(sentFor(asked.sessionId).map((message) => message.kind)),
        (kinds) => kinds.includes('permissionResolved'),
      );

      // Nothing is left armed: no announcement can land after the withdrawal.
      expect(harness.app.get(PushDispatcher).pending).toBe(0);
      expect(sentFor(asked.sessionId).map((message) => message.kind)).toEqual([
        'permissionRequested',
        'permissionResolved',
      ]);
    });

    it('withdraws only after the retry on the wire has landed — S-51', async () => {
      await approvedDevice('install-1', 'token-one');
      failTheFirstAnnouncement();
      const asked = await askedWithNobodyWatching();

      let land = (): void => undefined;
      provider.held = new Promise((resolve) => {
        land = resolve;
      });
      await waitFor(
        'the retry to be on the wire',
        () => Promise.resolve(sentFor(asked.sessionId).length),
        (count) => count === 2,
        5_000,
      );

      await watchAgain(asked);
      asked.socket.send({
        ...commandFrame('permission.resolve', { requestId: asked.requestId, decision: 'allow' }),
        kind: 'response',
      });
      await until(asked.socket, 'permission.resolved');

      // Answered, and the withdrawal is waiting for the announcement still in flight.
      expect(sentFor(asked.sessionId).map((message) => message.kind)).toEqual([
        'permissionRequested',
        'permissionRequested',
      ]);

      provider.held = null;
      land();

      const kinds = await waitFor(
        'the withdrawal, after the announcement',
        () => Promise.resolve(sentFor(asked.sessionId).map((message) => message.kind)),
        (seen) => seen.includes('permissionResolved'),
      );
      expect(kinds).toEqual(['permissionRequested', 'permissionRequested', 'permissionResolved']);
    });
  });

  // Plan 17, F3: approving the phone in the browser tells the phone.
  describe('a phone approved in the browser', () => {
    const approvals = (deviceId: string): PushMessage[] =>
      provider.sent.filter(
        (message) => message.kind === 'deviceApproved' && message.target.deviceId === deviceId,
      );

    // S-125 · the approval reaches that phone, and only that phone, once.
    it('is told, once, in its own language — S-125', async () => {
      const deviceId = await approvedDevice('install-approved', 'token-approved');

      const told = await waitFor(
        'the approval to reach the phone',
        () => Promise.resolve(approvals(deviceId)),
        (messages) => messages.length > 0,
      );
      expect(told.map((message) => message.target.token)).toEqual(['token-approved']);

      const token = await identity.accessToken({ subject: SUBJECT, authTime: new Date() });
      const again = await http()
        .post(`/devices/${deviceId}/approval`)
        .set('authorization', `Bearer ${token}`)
        .send({});
      expect(again.status).toBe(200);
      expect(approvals(deviceId)).toHaveLength(1);
    });

    // S-124 · a token the provider says is gone is erased; the approval stands, answered 200.
    it('erases a token the provider refused, and stays approved — S-124', async () => {
      provider.answer = (message) =>
        message.kind === 'deviceApproved' ? 'tokenRejected' : 'delivered';

      try {
        const deviceId = await approvedDevice('install-gone', 'token-gone');

        const row = await waitFor(
          'the refused token to be erased',
          async () =>
            (
              await context().db.execute(
                `SELECT status, push_token FROM devices WHERE id = '${deviceId}'`,
              )
            ).rows[0] as { status: string; push_token: string | null } | undefined,
          (found) => found?.push_token === null,
        );
        expect(row?.status).toBe('approved');
      } finally {
        provider.answer = () => 'delivered';
      }
    });
  });

  // Plan 17, B-08: every push's outcome goes back to the device it was for — the word and the
  // instant, nothing it carried.
  describe('the outcome on the device (plan 17)', () => {
    /** The device's last push, as its row holds it. */
    const lastPush = async (
      deviceId: string,
    ): Promise<{ outcome: string | null; at: unknown; token: string | null; status: string }> => {
      const rows = await context().db.execute(
        `SELECT last_push_outcome, last_push_at, push_token, status FROM devices WHERE id = '${deviceId}'`,
      );
      const found = rows.rows[0] ?? {};

      return {
        outcome: (found['last_push_outcome'] as string | null | undefined) ?? null,
        at: found['last_push_at'] ?? null,
        token: (found['push_token'] as string | null | undefined) ?? null,
        status: String(found['status']),
      };
    };

    /** Forgets what the approval's own push left, so a test sees only the push it is about. */
    const forgetLastPush = async (): Promise<void> => {
      await context().db.execute(
        'UPDATE devices SET last_push_at = NULL, last_push_outcome = NULL',
      );
    };

    // S-21
    it('records a delivered push on the device it reached, and on no other — S-21', async () => {
      const reached = await approvedDevice('install-1', 'token-one');
      const unreachable = await approvedDevice('install-2', null);
      await forgetLastPush();

      await askedWithNobodyWatching();

      const recorded = await waitFor(
        'the outcome to reach the device',
        () => lastPush(reached),
        (found) => found.outcome !== null,
      );
      expect(recorded.outcome).toBe('delivered');
      expect(recorded.at).not.toBeNull();
      expect((await lastPush(unreachable)).outcome).toBeNull();
    });

    // S-22
    it('reads as "token refused" after the provider refuses it: no token, still approved — S-22', async () => {
      const deviceId = await approvedDevice('install-1', 'token-one');
      provider.answer = () => 'tokenRejected';

      await askedWithNobodyWatching();

      await waitFor(
        'the refused token to be erased',
        () => lastPush(deviceId),
        (found) => found.token === null && found.outcome === 'tokenRejected',
      );

      const token = await identity.accessToken({ subject: SUBJECT });
      const device = await http()
        .get(`/devices/${deviceId}`)
        .set('authorization', `Bearer ${token}`);

      expect(device.body).toMatchObject({
        status: 'approved',
        push: { tokenPresent: false, lastDelivery: { outcome: 'tokenRejected' } },
      });
    });
  });
});
