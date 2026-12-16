import { mkdirSync } from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import type { Envelope } from '@remote-claude/contracts';

import { PUSH_SENDER } from '@application/notification';
import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import type { QueryFactory } from '@adapter/outbound/engines/claude/query.factory';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import { ScriptedTranscripts } from '../../../../fakes/agent-sdk/scripted-transcripts';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { waitFor } from '../../../../support/app/wait-for';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { RecordingPushSender } from '../../../../support/fakes/recording-push';
import { recordSpend } from '../../../../support/usage/usage-budget-support';

/** One person per scenario: budgets, spend and the admission's memory are all per user. */
const USERS = {
  s101: 'auth|budget-101',
  s102: 'auth|budget-102',
  s103: 'auth|budget-103',
  s104blocked: 'auth|budget-104-blocked',
  s104free: 'auth|budget-104-free',
  s105: 'auth|budget-105',
  s106: 'auth|budget-106',
  s108: 'auth|budget-108',
} as const;

/** Fewer sessions than the refused starts of S-103: a refusal that held a slot would be seen. */
const MAX_SESSIONS = 3;

/** A daily budget of the whole account that refuses from 100 % — crossed by one `text-turn`. */
const BLOCKING = { scope: 'user', period: 'day', limit: '0.05', mode: 'block' } as const;

/** What a refused frame says, as a test reads it. */
interface Refusal {
  readonly code: string;
  readonly messageKey: string;
  readonly params: Record<string, unknown>;
}

/** A person signed in over the socket and over HTTP. */
interface Person {
  readonly socket: TestSocket;
  readonly token: string;
}

/**
 * The budgets refusing new turns through the whole stack (plan 16, B-26): the scripted SDK's turns
 * are recorded by the real `usage` module in a real PostgreSQL, the budgets are created over HTTP,
 * and `session.prompt` / `session.start` are answered by the real gateway — the admission asked by
 * `session` through the port `usage` implements.
 */
describe('budgets refusing new turns — plan 16, B-26', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let root: string;
  // With a store, every turn has ids of its own — as the real CLI's — so two sessions' first turns
  // are two turns of usage, never one recorded twice.
  const sdk = scriptedSdk({ fixture: 'text-turn', transcripts: new ScriptedTranscripts() });
  const spawnedIn: string[] = [];
  const provider = new RecordingPushSender();
  const open: TestSocket[] = [];
  const sessions: { socket: TestSocket; sessionId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    const allowlist = writeTestAllowlist(Object.values(USERS));
    root = allowlist.root;
    for (const folder of ['a', 'a/b', 'ab']) {
      mkdirSync(path.join(root, folder));
    }

    const createQuery: QueryFactory = (params) => {
      spawnedIn.push(String(params.options.cwd));
      return sdk.createQuery(params);
    };
    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder
          .overrideProvider(QUERY_FACTORY)
          .useValue(createQuery)
          .overrideProvider(PUSH_SENDER)
          .useValue(provider),
      allowlist,
      {
        RC_SESSION_MAX_CONCURRENT: String(MAX_SESSIONS),
        // Long, so the question of S-102 is still open when its second prompt is queued.
        RC_PERMISSION_TIMEOUT_MS: '30000',
      },
    );
  });

  afterEach(async () => {
    for (const { socket, sessionId } of sessions.splice(0)) {
      if (socket.isOpen) {
        socket.send(commandFrame('session.close', { sessionId }));
        await until(socket, 'session.closed').catch(() => undefined);
      }
    }
    for (const socket of open.splice(0)) {
      socket.close();
    }
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const server = () => harness.app.getHttpServer() as http.Server;
  const db = (): PersistenceContext['db'] =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  async function signIn(subject: string): Promise<Person> {
    const token = await identity.accessToken({ subject });
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token,
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await socket.next();
    return { socket, token };
  }

  /** The first frame of one of [types], whatever came before it. */
  async function until(socket: TestSocket, ...types: string[]): Promise<Envelope> {
    const seen: string[] = [];
    for (let taken = 0; taken < 400; taken += 1) {
      const frame = await socket.next();
      if (types.includes(frame.type)) {
        return frame;
      }
      seen.push(frame.type);
    }
    throw new Error(`none of ${types.join(', ')} in: ${seen.join(', ')}`);
  }

  async function budget(person: Person, body: object): Promise<string> {
    const response = await request(server())
      .post('/usage/budgets')
      .set('authorization', `Bearer ${person.token}`)
      .send(body);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return String(response.body.id);
  }

  async function change(person: Person, budgetId: string, body: object | null): Promise<void> {
    const route = `/usage/budgets/${budgetId}`;
    const sent =
      body === null ? request(server()).delete(route) : request(server()).patch(route).send(body);
    const response = await sent.set('authorization', `Bearer ${person.token}`);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
  }

  /** `session.start` in [folder]: the id of the session, or the refusal. */
  async function start(person: Person, folder: string = root): Promise<string | Refusal> {
    person.socket.send(commandFrame('session.start', { workspacePath: folder }));
    const frame = await until(person.socket, 'session.started', 'error');
    if (frame.type === 'error') {
      return frame.payload as unknown as Refusal;
    }
    const sessionId = String(frame.payload?.['sessionId']);
    sessions.push({ socket: person.socket, sessionId });
    return sessionId;
  }

  async function started(person: Person, folder: string = root): Promise<string> {
    const outcome = await start(person, folder);
    expect(typeof outcome, JSON.stringify(outcome)).toBe('string');
    return outcome as string;
  }

  function prompt(person: Person, sessionId: string, text: string): void {
    person.socket.send(commandFrame('session.prompt', { sessionId, text }));
  }

  /** Prompts and answers how it ended: the turn completed, or the refusal of the prompt. */
  async function turn(person: Person, sessionId: string, text: string): Promise<'ran' | Refusal> {
    prompt(person, sessionId, text);
    const frame = await until(person.socket, 'turn.completed', 'error');
    return frame.type === 'error' ? (frame.payload as unknown as Refusal) : 'ran';
  }

  /** A turn that ran, and whose usage was written — weighed by the budgets already. */
  async function spentTurn(person: Person, sessionId: string, text: string): Promise<void> {
    expect(await turn(person, sessionId, text)).toBe('ran');
    await waitFor(
      'the usage of the turn',
      async () =>
        (
          await db().execute<{ count: number }>(
            sql`SELECT count(*)::int AS count FROM usage_turns WHERE session_id = ${sessionId}`,
          )
        ).rows[0]?.count ?? 0,
      (count) => count > 0,
      15_000,
    );
  }

  const exceeded = expect.objectContaining({
    code: 'USAGE_BUDGET_EXCEEDED',
    messageKey: 'usage.error.budgetExceeded',
  });

  it('completes the turn that crosses, and refuses the next prompt until the period turns — S-101', async () => {
    const person = await signIn(USERS.s101);
    const budgetId = await budget(person, BLOCKING);
    const sessionId = await started(person);

    expect(await turn(person, sessionId, 's101 crossing turn')).toBe('ran');
    const refusal = await turn(person, sessionId, 's101 refused prompt');

    expect(refusal).toEqual(exceeded);
    const params = (refusal as Refusal).params;
    expect(params).toMatchObject({
      budgetId,
      scope: 'user',
      period: 'day',
      unit: 'usd',
      limit: '0.05',
      spent: '0.06',
    });
    expect(params['retryAfterSeconds']).toBeGreaterThan(0);
    expect(params['retryAfterSeconds']).toBeLessThanOrEqual(86_400);
    expect(Date.parse(String(params['resetsAt']))).toBeGreaterThan(Date.now());
    expect(sdk.record.turns).toContain('s101 crossing turn');
    expect(sdk.record.turns).not.toContain('s101 refused prompt');
  });

  it('runs the prompt queued while the crossing turn ran, and refuses the one after — S-102', async () => {
    const person = await signIn(USERS.s102);
    await budget(person, { ...BLOCKING, limit: '0.1' });
    const sessionId = await started(person);

    prompt(person, sessionId, '[fixture:tool-turn] s102 crossing turn');
    const asked = await until(person.socket, 'permission.requested');
    prompt(person, sessionId, 's102 queued prompt');
    await until(person.socket, 'prompt.queued');
    person.socket.send(
      commandFrame('permission.resolve', {
        requestId: String(asked.payload?.['requestId']),
        decision: 'allow',
      }),
    );
    await until(person.socket, 'turn.completed');
    await until(person.socket, 'turn.completed');

    expect(await turn(person, sessionId, 's102 prompt after')).toEqual(exceeded);
    expect(sdk.record.turns).toContain('s102 queued prompt');
    expect(sdk.record.turns).not.toContain('s102 prompt after');
  });

  it('refuses a new session before anything spawns, and holds no slot for it — S-103', async () => {
    const person = await signIn(USERS.s103);
    await recordSpend(harness.app, 's103-spend', USERS.s103, '1');
    const budgetId = await budget(person, { ...BLOCKING, limit: '0.5' });
    const spawned = spawnedIn.length;

    for (let attempt = 0; attempt <= MAX_SESSIONS; attempt += 1) {
      expect(await start(person)).toEqual(exceeded);
    }
    expect(spawnedIn).toHaveLength(spawned);

    await change(person, budgetId, { limit: '1000', unit: 'usd' });
    await started(person);
    expect(spawnedIn).toHaveLength(spawned + 1);
  });

  it('refuses a person with a blocking budget when the database cannot weigh it, and lets the others through — S-104', async () => {
    const blocked = await signIn(USERS.s104blocked);
    const free = await signIn(USERS.s104free);
    await budget(blocked, { ...BLOCKING, limit: '1000' });
    const blockedSession = await started(blocked);
    const freeSession = await started(free);

    await db().execute(sql`ALTER TABLE usage_budgets RENAME TO usage_budgets_away`);
    try {
      const refusal = await turn(blocked, blockedSession, 's104 refused prompt');
      const passed = await turn(free, freeSession, 's104 free prompt');

      expect(refusal).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        messageKey: 'usage.error.admissionUnavailable',
        params: { retryAfterSeconds: 5 },
      });
      expect(passed).toBe('ran');
      expect(
        harness.log.lines.filter((line) => line['op'] === 'usage.admit' && line.level === 'error'),
      ).not.toHaveLength(0);
    } finally {
      await db().execute(sql`ALTER TABLE usage_budgets_away RENAME TO usage_budgets`);
    }

    expect(await turn(blocked, blockedSession, 's104 once it answers')).toBe('ran');
  });

  it('lets the next prompt through once the limit rises, the budget only warns or is gone — S-105', async () => {
    const person = await signIn(USERS.s105);
    const budgetId = await budget(person, BLOCKING);
    const sessionId = await started(person);
    await spentTurn(person, sessionId, 's105 crossing turn');
    expect(await turn(person, sessionId, 's105 refused')).toEqual(exceeded);

    await change(person, budgetId, { limit: '1000', unit: 'usd' });
    await spentTurn(person, sessionId, 's105 after raising');
    await change(person, budgetId, { limit: '0.01', unit: 'usd' });
    expect(await turn(person, sessionId, 's105 lowered again')).toEqual(exceeded);

    await change(person, budgetId, { mode: 'notify' });
    await spentTurn(person, sessionId, 's105 only warns');
    await change(person, budgetId, { mode: 'block' });
    expect(await turn(person, sessionId, 's105 blocks again')).toEqual(exceeded);

    await change(person, budgetId, null);
    expect(await turn(person, sessionId, 's105 deleted')).toBe('ran');
  });

  it('blocks only the folder of a folder budget and its subfolders — S-106', async () => {
    const person = await signIn(USERS.s106);
    const folder = path.join(root, 'a');
    await budget(person, { ...BLOCKING, scope: 'folder', folder });
    const inFolder = await started(person, folder);
    await spentTurn(person, inFolder, 's106 crossing turn');

    expect(await turn(person, inFolder, 's106 refused in the folder')).toEqual(exceeded);
    expect(await start(person, path.join(root, 'a', 'b'))).toEqual(
      expect.objectContaining({
        code: 'USAGE_BUDGET_EXCEEDED',
        params: expect.objectContaining({ scope: 'folder', folder }),
      }),
    );
    const sibling = await started(person, path.join(root, 'ab'));
    expect(await turn(person, sibling, 's106 sibling')).toBe('ran');
    const parent = await started(person, root);
    expect(await turn(person, parent, 's106 parent')).toBe('ran');
  });

  it('pushes each threshold crossed to every approved phone with a token, once, with no amount — S-108', async () => {
    const person = await signIn(USERS.s108);
    const english = await approvedDevice(USERS.s108, 'phone-en', 'token-en', 'en');
    const portuguese = await approvedDevice(USERS.s108, 'phone-pt', 'token-pt', 'pt-BR');
    await approvedDevice(USERS.s108, 'phone-silent', null, 'en');
    await budget(person, {
      scope: 'user',
      period: 'day',
      limit: '0.07',
      thresholds: [50, 80],
      push: true,
    });
    const sessionId = await started(person);

    await spentTurn(person, sessionId, 's108 crossing turn');
    const pushes = await waitFor(
      'the alerts pushed',
      () => Promise.resolve(provider.sent.filter((message) => message.kind === 'budgetAlert')),
      (sent) => sent.length >= 4,
      // Four pushes leave one by one through the provider: under the whole suite's load, 5 s saw
      // three of them (plan 40, cycle 16) — the wait is for delivery, not what is measured.
      15_000,
    );

    expect(pushes.map((message) => message.target.deviceId).sort()).toEqual(
      [english, english, portuguese, portuguese].sort(),
    );
    expect(pushes.map((message) => [message.target.deviceId, message.target.locale.value])).toEqual(
      expect.arrayContaining([
        [english, 'en'],
        [portuguese, 'pt-BR'],
      ]),
    );
    expect(new Set(pushes.map((message) => message.tag)).size).toBe(2);
    for (const message of pushes) {
      expect(Object.keys(message.params).sort()).toEqual(['alertId', 'period', 'threshold']);
      expect(message.reference).toBeNull();
    }
    expect([...new Set(pushes.map((message) => message.params['threshold']))].sort()).toEqual([
      '50',
      '80',
    ]);

    await spentTurn(person, sessionId, 's108 nothing more to cross');
    expect(provider.sent.filter((message) => message.kind === 'budgetAlert')).toHaveLength(4);
  });

  /** A phone of [subject], registered and approved over HTTP exactly as the app does. */
  async function approvedDevice(
    subject: string,
    installId: string,
    pushToken: string | null,
    locale: string,
  ): Promise<string> {
    const token = await identity.accessToken({ subject, authTime: new Date() });
    const registered = await request(server())
      .post('/devices')
      .set('authorization', `Bearer ${token}`)
      .send({
        installId,
        name: installId,
        platform: 'android',
        appVersion: '1.0.0',
        locale,
        ...(pushToken === null ? {} : { pushToken }),
      });
    const deviceId = String(registered.body.id);
    const approval = await request(server())
      .post(`/devices/${deviceId}/approval`)
      .set('authorization', `Bearer ${token}`)
      .send({});
    expect(approval.status, JSON.stringify(approval.body)).toBe(200);
    return deviceId;
  }
});
