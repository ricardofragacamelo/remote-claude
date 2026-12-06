import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { CloseDecisionUseCase, OpenDecisionUseCase } from '@application/decision';
import { PUSH_AUDIENCE } from '@application/notification';
import type { PushAudience } from '@application/notification';
import { UserId } from '@domain/auth';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import { anOpening } from '../../../../support/builders/decision.builder';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** The first label the recorded question of `plan-turn` offers. */
const LITERAL = "Describe only what's true (Recommended)";

/** The live decision box on the socket — plan 31, B-07, B-09. */
describe('following the decision box on the socket', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let root: string;
  const open: TestSocket[] = [];
  const started: { socket: TestSocket; sessionId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    const allowlist = writeTestAllowlist([SUBJECT]);
    root = allowlist.root;
    const scripted = scriptedSdk({ fixture: 'plan-turn' });
    harness = await startTestApp(
      database.url,
      identity,
      (builder) => builder.overrideProvider(QUERY_FACTORY).useValue(scripted.createQuery),
      allowlist,
      { RC_PERMISSION_TIMEOUT_MS: '60000', RC_QUESTION_TIMEOUT_MS: '60000' },
    );
  });

  afterEach(async () => {
    for (const { socket, sessionId } of started.splice(0)) {
      if (socket.isOpen) {
        socket.send(commandFrame('session.close', { sessionId }));
        await until(socket, 'session.closed').catch(() => undefined);
      }
    }
  });

  afterAll(async () => {
    for (const socket of open) {
      socket.close();
    }
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  async function connect(subject = SUBJECT, authenticate = true): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    if (authenticate) {
      socket.send(
        commandFrame('connection.authenticate', {
          token: await identity.accessToken({ subject }),
          locale: 'en',
          client: { kind: 'web', version: '0.0.0' },
        }),
      );
      await socket.next();
    }
    return socket;
  }

  async function until(socket: TestSocket, type: string, limit = 800): Promise<Envelope> {
    for (let taken = 0; taken < limit; taken += 1) {
      const frame = await socket.next();
      if (frame.type === type) {
        return frame;
      }
    }
    throw new Error(`no ${type}`);
  }

  async function follow(socket: TestSocket): Promise<string> {
    socket.send(commandFrame('decision.follow', {}));
    const ack = await until(socket, 'decision.following');
    return String(ack.payload?.['followId']);
  }

  let keys = 0;
  async function opened(subject = SUBJECT): Promise<string> {
    keys += 1;
    const view = await harness.app
      .get(OpenDecisionUseCase)
      .execute(anOpening({ userId: UserId.create(subject), idempotencyKey: `k${String(keys)}` }));
    return view.id;
  }

  it('tells a follow what opens and what is withdrawn, numbered by the follow — S-51', async () => {
    const socket = await connect();
    const followId = await follow(socket);

    const id = await opened();
    const opening = await until(socket, 'decision.opened');
    await harness.app.get(CloseDecisionUseCase).supersede(id, 'run stopped');
    const withdrawn = await until(socket, 'decision.superseded');

    expect(opening).toMatchObject({
      seq: 1,
      payload: { followId, decision: { id, status: 'open' } },
    });
    expect(withdrawn).toMatchObject({
      seq: 2,
      payload: { decision: { id, status: 'superseded', closedReason: 'run stopped' } },
    });
  });

  it('tells two connections of the owner, and nobody else — S-52', async () => {
    const mine = await connect();
    const mineToo = await connect();
    const theirs = await connect('auth|stranger');
    await follow(mine);
    await follow(mineToo);
    await follow(theirs);

    const id = await opened();

    expect((await until(mine, 'decision.opened')).payload?.['decision']).toMatchObject({ id });
    expect((await until(mineToo, 'decision.opened')).payload?.['decision']).toMatchObject({ id });
    const theirsNow = await opened('auth|stranger');
    expect((await until(theirs, 'decision.opened')).payload?.['decision']).toMatchObject({
      id: theirsNow,
    });
  });

  it('refuses a fifth follow, acks an unfollow twice, and refuses following before authenticating — S-53, S-54, S-56', async () => {
    const socket = await connect();
    const followId = await follow(socket);
    for (let index = 0; index < 3; index += 1) {
      await follow(socket);
    }
    socket.send(commandFrame('decision.follow', {}));
    const refused = await until(socket, 'error');
    expect(refused.payload).toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'decisionFollow' },
    });

    socket.send(commandFrame('decision.unfollow', { followId }));
    expect((await until(socket, 'command.accepted')).type).toBe('command.accepted');
    socket.send(commandFrame('decision.unfollow', { followId }));
    expect((await until(socket, 'command.accepted')).type).toBe('command.accepted');

    const stranger = await connect(SUBJECT, false);
    stranger.send(commandFrame('decision.follow', {}));
    const closure = await stranger.closed();
    expect(closure.code).toBeGreaterThanOrEqual(4000);
  });

  it('projects a question of a session live, and tells a follow when another screen answered it — S-41, S-43, S-102', async () => {
    const watcher = await connect();
    await follow(watcher);
    const asking = await connect();
    asking.send(commandFrame('session.start', { workspacePath: root }));
    const sessionId = String((await until(asking, 'session.started')).payload?.['sessionId']);
    started.push({ socket: asking, sessionId });
    asking.send(commandFrame('session.prompt', { sessionId, text: 'plan the readme' }));
    const request = await until(asking, 'permission.requested');
    const requestId = String(request.payload?.['requestId']);

    const projected = await until(watcher, 'decision.opened');
    expect(projected.payload?.['decision']).toMatchObject({
      id: `permission:${requestId}`,
      source: 'question',
      blocks: 'session',
      session: sessionId,
      request: { requestId, kind: 'question' },
    });

    // Following the box is not watching the session (D-26): only the asking socket is.
    const audience = harness.app.get<PushAudience>(PUSH_AUDIENCE);
    asking.send(commandFrame('session.detach', { sessionId }));
    await until(asking, 'command.accepted');
    expect(audience.isWatching(UserId.create(SUBJECT), sessionId)).toBe(false);
    asking.send(commandFrame('session.attach', { sessionId }));
    await until(asking, 'session.attached');

    asking.send(
      commandFrame('permission.resolve', {
        requestId,
        decision: 'allow',
        answers: [{ questionId: 'q1', selected: [LITERAL] }],
      }),
    );
    const answered = await until(watcher, 'decision.answered');
    expect(answered.payload?.['decision']).toMatchObject({
      id: `permission:${requestId}`,
      status: 'answered',
      answeredFrom: 'web',
    });
  });

  it('lets go of the follows of a connection that dropped — S-55', async () => {
    const socket = await connect();
    await follow(socket);
    socket.close();

    const other = await connect();
    await follow(other);
    await opened();

    expect((await until(other, 'decision.opened')).seq).toBe(1);
  });
});
