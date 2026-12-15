import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { CloseSessionUseCase, SessionRegistry } from '@application/session';
import { UserId } from '@domain/auth';
import { SUBJECT } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const VALID = workflowText('Avisar', '  hello:\n    action: notify\n    message: "oi"\n');
const BROKEN = workflowText('Avisar', '  hello:\n    action: notify\n');

/**
 * The live conversation of the workflow assistant over the socket (plan 39, B-07): the watch, the
 * moves of a request, two connections, the end — against the real application and the scripted SDK.
 */
describe('the watch of the workflow assistant', () => {
  let w: WorkflowApp;
  let workflowId: string;
  const sockets: TestSocket[] = [];

  beforeAll(async () => {
    w = await startWorkflowApp({ RC_SESSION_MAX_CONCURRENT: '2' });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    for (const live of w.harness.app.get(SessionRegistry).all()) {
      await w.harness.app
        .get(CloseSessionUseCase)
        .execute(live.session.id.value, UserId.create(SUBJECT));
    }
    await w.reset();
    const created = await w.http().post('/workflows').set(w.auth()).send({ yaml: VALID });
    workflowId = created.body.id as string;
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) {
      socket.close();
    }
  });

  /** The answers of the turns, in order — the last one repeats. */
  function answers(...outputs: Record<string, unknown>[]): void {
    const queue = [...outputs];
    Object.defineProperty(w.script, 'structuredOutput', {
      configurable: true,
      enumerable: true,
      get: () => (queue.length > 1 ? queue.shift() : queue[0]),
    });
  }

  async function opened(): Promise<string> {
    const response = await w
      .http()
      .post('/workflow-builder/conversations')
      .set(w.auth())
      .send({ workflowId, workspace: w.root, locale: 'en' })
      .expect(201);
    return response.body.id as string;
  }

  async function connect(subject = SUBJECT): Promise<TestSocket> {
    const socket = await TestSocket.open(w.harness.url);
    sockets.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await w.identity.accessToken({ subject }),
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await socket.next();
    return socket;
  }

  /** The frames until one of [type] — or the error of a command. */
  async function until(socket: TestSocket, type: string): Promise<Envelope[]> {
    const seen: Envelope[] = [];
    for (;;) {
      const frame = await socket.next();
      seen.push(frame);
      if (frame.type === type || frame.kind === 'error') {
        return seen;
      }
    }
  }

  /** The `changed` frames until the conversation is in [state]. */
  async function movesUntil(socket: TestSocket, state: string): Promise<Envelope[]> {
    const moves: Envelope[] = [];
    for (;;) {
      const frame = await socket.next();
      if (frame.type !== 'workflowBuilder.changed') {
        continue;
      }
      moves.push(frame);
      const conversation = frame.payload?.['conversation'] as { state: string } | undefined;
      if (conversation?.state === state) {
        return moves;
      }
    }
  }

  async function watch(socket: TestSocket, conversationId: string): Promise<Envelope> {
    socket.send(commandFrame('workflowBuilder.watch', { conversationId }));
    const frames = await until(socket, 'workflowBuilder.watching');
    return frames.at(-1) as Envelope;
  }

  const ask = (id: string, prompt = 'a notice') =>
    w
      .http()
      .post(`/workflow-builder/conversations/${id}/turns`)
      .set(w.auth())
      .send({ prompt, yaml: '' })
      .expect(202);

  it('answers the watch with the conversation as it is — S-30', async () => {
    const id = await opened();
    const socket = await connect();
    const ack = await watch(socket, id);

    expect(ack.kind).toBe('ack');
    expect(ack.payload).toMatchObject({
      watchId: expect.any(String),
      conversation: { id, workflowId, state: 'idle', turns: [] },
    });
  });

  it('refuses another person’s conversation and one nobody has, alike — S-31', async () => {
    const id = await opened();
    const theirs = await connect('auth|someone-else');
    const refused = await watch(theirs, id);
    const mine = await connect();
    const gone = await watch(mine, 'nobody-has-it');

    for (const frame of [refused, gone]) {
      expect(frame.kind).toBe('error');
      expect(frame.payload).toMatchObject({ code: 'WORKFLOW_BUILDER_NOT_FOUND' });
    }
  });

  it('sends thinking, a round of correction and the proposal, in order — S-32, S-36', async () => {
    answers({ reply: 'First.', yaml: BROKEN }, { reply: 'Fixed.', yaml: VALID });
    const id = await opened();
    const socket = await connect();
    const ack = await watch(socket, id);
    await ask(id);

    const moves = await movesUntil(socket, 'ready');
    const states = moves.map(
      (frame) => (frame.payload?.['conversation'] as { state: string }).state,
    );
    expect(states[0]).toBe('thinking');
    expect(states).toContain('fixing');
    expect(states.at(-1)).toBe('ready');
    const last = moves.at(-1)?.payload?.['conversation'] as {
      turns: { sent: number; proposal: { valid: boolean; rounds: number } }[];
    };
    expect(last.turns[0]).toMatchObject({ sent: 2, proposal: { valid: true, rounds: 1 } });
    expect(moves.every((frame) => frame.payload?.['watchId'] === ack.payload?.['watchId'])).toBe(
      true,
    );
    expect(moves.every((frame) => typeof frame.seq === 'number')).toBe(true);
  });

  it('tells two connections each move once — S-33', async () => {
    answers({ reply: 'Here.', yaml: VALID });
    const id = await opened();
    const one = await connect();
    const two = await connect();
    await watch(one, id);
    await watch(two, id);
    await ask(id);

    const [first, second] = await Promise.all([movesUntil(one, 'ready'), movesUntil(two, 'ready')]);
    expect(first.length).toBe(second.length);
    expect(new Set(first.map((frame) => frame.seq)).size).toBe(first.length);
  });

  it('stops on unwatch, and unwatches again without failing — S-34', async () => {
    answers({ reply: 'Here.', yaml: VALID });
    const id = await opened();
    const socket = await connect();
    const ack = await watch(socket, id);
    const watchId = ack.payload?.['watchId'] as string;

    socket.send(commandFrame('workflowBuilder.unwatch', { watchId }));
    expect((await until(socket, 'command.accepted')).at(-1)?.kind).not.toBe('error');
    socket.send(commandFrame('workflowBuilder.unwatch', { watchId }));
    expect((await until(socket, 'command.accepted')).at(-1)?.kind).not.toBe('error');
    socket.send(commandFrame('workflowBuilder.unwatch', { watchId: 'nothing' }));
    expect((await until(socket, 'command.accepted')).at(-1)?.kind).not.toBe('error');

    await ask(id);
    // Something after the request, so the socket has a frame to give: nothing of the watch came.
    socket.send(commandFrame('workflowBuilder.watch', { conversationId: id }));
    const next = await until(socket, 'workflowBuilder.watching');
    expect(next.filter((frame) => frame.type === 'workflowBuilder.changed')).toEqual([]);
  });

  it('sends the end, with its reason — S-37', async () => {
    const id = await opened();
    const socket = await connect();
    await watch(socket, id);
    await w.http().delete(`/workflow-builder/conversations/${id}`).set(w.auth()).expect(204);

    const moves = await movesUntil(socket, 'ended');
    expect(moves.at(-1)?.payload?.['conversation']).toMatchObject({
      state: 'ended',
      endedReason: 'closed',
    });
  });
});
