import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { Envelope } from '@remote-claude/contracts';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { AnswerConflicts } from '@application/workflow';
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

/** The labels the recorded `AskUserQuestion` of `plan-turn` offers — its header is `README angle`. */
const LITERAL = "Describe only what's true (Recommended)";
const HEADER = 'README angle';

const answering = (name: string, answer: string, where = '') => `format: remote-claude/workflow@1
name: ${name}
trigger:
  on: session.questionAsked${where === '' ? '' : `\n  where: ${where}`}
steps:
  answer:
    action: question.answer
    answers: { "${HEADER}": "${answer}" }
`;

const NOTIFYING = `format: remote-claude/workflow@1
name: Notify
trigger: { on: session.questionAsked }
steps:
  tell: { action: notify, message: asked }
`;

/**
 * A workflow answering a question with a fixed answer (plan 35, F2), against the real application:
 * the trigger index, the claim, the run, the permission module and the agent's verdict.
 */
describe('a fixed answer of a workflow, over the socket', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let root: string;
  let scripted: ReturnType<typeof scriptedSdk>;
  const open: TestSocket[] = [];
  const started: { socket: TestSocket; sessionId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    const allowlist = writeTestAllowlist([SUBJECT]);
    root = allowlist.root;
    scripted = scriptedSdk({ fixture: 'plan-turn' });
    harness = await startTestApp(
      database.url,
      identity,
      (builder) => builder.overrideProvider(QUERY_FACTORY).useValue(scripted.createQuery),
      allowlist,
      { RC_PERMISSION_TIMEOUT_MS: '60000', RC_QUESTION_TIMEOUT_MS: '30000' },
    );
    token = await identity.accessToken({ subject: SUBJECT });
  });

  beforeEach(async () => {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    await db.execute(sql`TRUNCATE TABLE "workflows", "workflow_runs", "workflow_settings" CASCADE`);
  });

  afterEach(async () => {
    for (const { socket, sessionId } of started.splice(0)) {
      if (socket.isOpen) {
        socket.send(commandFrame('session.close', { sessionId }));
        await until(socket, 'session.closed').catch(() => undefined);
      }
    }
    for (const id of await workflowIds()) {
      await http()
        .delete(`/workflows/${id}`)
        .set({ authorization: `Bearer ${token}` });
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

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const db = () => harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  async function workflowIds(): Promise<string[]> {
    return (await db().execute<{ id: string }>(sql`SELECT id FROM workflows`)).rows.map(
      (row) => row.id,
    );
  }

  async function active(yaml: string): Promise<string> {
    const created = await http()
      .post('/workflows')
      .set({ authorization: `Bearer ${token}` })
      .send({ yaml })
      .expect(201);
    await http()
      .post(`/workflows/${created.body.id as string}/activation`)
      .set({ authorization: `Bearer ${token}` })
      .send({ version: 1, contentHash: created.body.latest.head.contentHash })
      .expect(200);
    return created.body.id as string;
  }

  async function runs() {
    return (
      await db().execute<{ id: string; workflow_id: string; status: string; steps: unknown }>(
        sql`SELECT r.id, r.workflow_id, r.status, (
              SELECT json_agg(json_build_object('step', s.step, 'status', s.status, 'output', s.output)
                              ORDER BY s.seq)
              FROM workflow_run_steps s WHERE s.run_id = r.id) AS steps
            FROM workflow_runs r ORDER BY r.created_at`,
      )
    ).rows;
  }

  async function connect(): Promise<TestSocket> {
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
    return socket;
  }

  async function until(socket: TestSocket, type: string, limit = 800): Promise<Envelope> {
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

  async function asked(socket: TestSocket): Promise<{ request: Envelope; requestId: string }> {
    socket.send(commandFrame('session.start', { workspacePath: root }));
    await socket.next();
    const sessionId = String((await until(socket, 'session.started')).payload?.['sessionId']);
    started.push({ socket, sessionId });
    socket.send(commandFrame('session.prompt', { sessionId, text: 'plan the readme' }));
    const request = await until(socket, 'permission.requested');
    return { request, requestId: String(request.payload?.['requestId']) };
  }

  it('answers the question with the label the workflow wrote, and the agent gets it — S-51, S-58', async () => {
    const id = await active(answering('Angle', LITERAL));
    const socket = await connect();

    const { request, requestId } = await asked(socket);
    expect(request.payload).toMatchObject({ handledBy: { workflowId: id, workflowName: 'Angle' } });

    const resolved = await until(socket, 'permission.resolved');
    expect(resolved.payload).toMatchObject({
      requestId,
      via: 'workflow',
      answeredBy: { workflowId: id, workflowName: 'Angle', step: 'answer' },
      answers: [{ questionId: 'q1', selected: [LITERAL] }],
    });
    const verdicts = await waitFor(
      'the SDK to be answered',
      () =>
        Promise.resolve(scripted.record.verdicts.filter((each) => each.requestId === requestId)),
      (found) => found.length > 0,
    );
    expect(verdicts[0]?.result).toMatchObject({ behavior: 'allow' });
    const done = await waitFor(
      'the run to finish',
      runs,
      (rows) => rows[0]?.status === 'succeeded',
    );
    expect(done).toHaveLength(1);
    expect(done[0]?.steps).toEqual([
      expect.objectContaining({ step: 'answer', status: 'succeeded' }),
    ]);
  });

  it('hands a label that is not an option to the person, and the run fails — S-61', async () => {
    await active(answering('Wrong', 'Nope'));
    const socket = await connect();

    const { requestId } = await asked(socket);

    const back = await until(socket, 'permission.handedOver');
    expect(back.payload).toMatchObject({ requestId, reason: 'invalidAnswer' });
    await waitFor('the run to fail', runs, (rows) => rows[0]?.status === 'failed');
  });

  it('leaves a question its `where` does not match to the person — S-52', async () => {
    await active(answering('Elsewhere', LITERAL, '{ workspace: /srv/somewhere/else }'));
    const socket = await connect();

    const { request } = await asked(socket);

    expect(request.payload).not.toHaveProperty('handledBy');
    expect(await runs()).toEqual([]);
  });

  it('lets two workflows that match answer nothing, and marks both — S-53', async () => {
    const first = await active(answering('First', LITERAL));
    const second = await active(answering('Second', LITERAL));
    const socket = await connect();

    const { request, requestId } = await asked(socket);

    expect(request.payload).not.toHaveProperty('handledBy');
    const back = await until(socket, 'permission.handedOver');
    expect(back.payload).toMatchObject({ requestId, reason: 'conflict' });
    expect(await runs()).toEqual([]);
    const conflicts = harness.app.get(AnswerConflicts);
    expect(conflicts.of(first).map((workflow) => workflow.workflowId)).toEqual([second]);
    expect(conflicts.of(second).map((workflow) => workflow.workflowId)).toEqual([first]);
  });

  it('does not claim while the switch holds every workflow — S-54', async () => {
    await active(answering('Paused', LITERAL));
    await http()
      .put('/workflows/pause')
      .set({ authorization: `Bearer ${token}` })
      .send({ paused: true })
      .expect(200);
    const socket = await connect();

    const { request } = await asked(socket);

    expect(request.payload).not.toHaveProperty('handledBy');
  });

  /** Opens a session, answers its question as a person, and returns the plan it proposes next. */
  async function proposed(socket: TestSocket): Promise<Envelope> {
    const { requestId } = await asked(socket);
    socket.send(
      commandFrame('permission.resolve', {
        requestId,
        decision: 'allow',
        answers: [{ questionId: 'q1', selected: [LITERAL] }],
      }),
    );
    for (;;) {
      const frame = await until(socket, 'permission.requested');
      if ((frame.payload?.['interaction'] as { kind?: string } | undefined)?.kind === 'plan') {
        return frame;
      }
    }
  }

  const deciding = (decision: string) => `format: remote-claude/workflow@1
name: Plans
trigger: { on: session.planProposed }
steps:
  decide:
    action: plan.decide
    ${decision}
`;

  it('approves the plan, and the session goes on in the mode the step wrote — S-66', async () => {
    await active(deciding('decision: approve\n    thenMode: acceptEdits'));
    const socket = await connect();

    const plan = await proposed(socket);
    const resolved = await until(socket, 'permission.resolved');

    expect(plan.payload).toMatchObject({ handledBy: { workflowName: 'Plans' } });
    expect(resolved.payload).toMatchObject({ decision: 'allow', via: 'workflow' });
    await waitFor(
      'the mode',
      () => Promise.resolve(scripted.record.modes),
      (modes) => modes.includes('acceptEdits'),
    );
  });

  it('refuses the plan with the reason the step wrote, which the agent receives — S-66', async () => {
    await active(deciding('decision: reject\n    reason: "cover the tests first"'));
    const socket = await connect();

    const plan = await proposed(socket);
    const resolved = await until(socket, 'permission.resolved');

    expect(resolved.payload).toMatchObject({ decision: 'deny', via: 'workflow' });
    const requestId = String(plan.payload?.['requestId']);
    const verdicts = await waitFor(
      'the SDK to be answered',
      () =>
        Promise.resolve(scripted.record.verdicts.filter((each) => each.requestId === requestId)),
      (found) => found.length > 0,
    );
    expect(JSON.stringify(verdicts[0]?.result)).toContain('cover the tests first');
  });

  it('creates one run when the bus brings the fact after the claim — S-56, S-57', async () => {
    await active(answering('Once', LITERAL));
    await active(NOTIFYING);
    const socket = await connect();

    await asked(socket);
    await until(socket, 'permission.resolved');

    const rows = await waitFor('both runs', runs, (found) => found.length >= 2);
    expect(rows).toHaveLength(2);
  });
});
