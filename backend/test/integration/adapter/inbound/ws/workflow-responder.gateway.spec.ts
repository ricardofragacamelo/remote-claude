import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import type { Envelope } from '@remote-claude/contracts';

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
import { deleteWorkflows, truncated } from '../../../../support/app/workflow-cleanup';

/** The label `plan-turn` recommends, and what `responder-turn` answers. */
const LITERAL = "Describe only what's true (Recommended)";

/** A workflow whose responder answers the question as the recording [fixture] did. */
const answering = (fixture: string, extra = '') => `format: remote-claude/workflow@1
name: Architect
trigger: { on: session.questionAsked }
steps:
  answer:
    action: question.answer
    responder:
      prompt: "You are the architect. [fixture:${fixture}]"${extra}
`;

/** A workflow whose reviewer decides the plan as the recording [fixture] did. */
const reviewing = (fixture: string) => `format: remote-claude/workflow@1
name: Reviewer
trigger: { on: session.planProposed }
steps:
  decide:
    action: plan.decide
    thenMode: acceptEdits
    responder:
      prompt: "You are the reviewer. [fixture:${fixture}]"
`;

/**
 * The responder of a question and the reviewer of a plan (plan 35, F3), against the real application
 * and the recorded turns of the real agent: the question of `plan-turn` asked, a read-only session
 * opened to answer it, and what it answered given — or handed to the person.
 */
describe('a responder of a workflow, over the socket', () => {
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
    await truncated(
      harness,
      sql`TRUNCATE TABLE "workflows", "workflow_runs", "workflow_settings" CASCADE`,
    );
  });

  afterEach(async () => {
    for (const { socket, sessionId } of started.splice(0)) {
      if (socket.isOpen) {
        socket.send(commandFrame('session.close', { sessionId }));
        await until(socket, 'session.closed').catch(() => undefined);
      }
    }
    await deleteWorkflows(harness, token);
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
      await db().execute<{ id: string; status: string; cost_amount: string | null }>(
        sql`SELECT id, status, cost_amount FROM workflow_runs ORDER BY created_at`,
      )
    ).rows;
  }

  async function stepsOf(runId: string) {
    return (
      await db().execute<{
        step: string;
        status: string;
        output: Record<string, unknown> | null;
        error: Record<string, unknown> | null;
      }>(
        sql`SELECT step, status, output, error FROM workflow_run_steps WHERE run_id = ${runId} ORDER BY seq`,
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

  async function until(socket: TestSocket, type: string, limit = 2_000): Promise<Envelope> {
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

  /** Opens a session of the person, prompts it, and returns the first request [type] it asks. */
  async function asked(socket: TestSocket, kind: 'question' | 'plan'): Promise<Envelope> {
    socket.send(commandFrame('session.start', { workspacePath: root }));
    await socket.next();
    const sessionId = String((await until(socket, 'session.started')).payload?.['sessionId']);
    started.push({ socket, sessionId });
    socket.send(commandFrame('session.prompt', { sessionId, text: 'plan the readme' }));
    for (;;) {
      const frame = await until(socket, 'permission.requested');
      const asking = (frame.payload?.['interaction'] as { kind?: string } | undefined)?.kind;
      if (asking === kind) {
        return frame;
      }
      // The recording asks its question before its plan: a person answers it, to reach the plan.
      if (asking === 'question') {
        socket.send(
          commandFrame('permission.resolve', {
            requestId: frame.payload?.['requestId'],
            decision: 'allow',
            answers: [{ questionId: 'q1', selected: [LITERAL] }],
          }),
        );
      }
    }
  }

  it('answers with the choice a sure responder made, in a read-only session, at the run`s cost — S-71, S-73, S-78', async () => {
    await active(answering('responder-turn'));
    const socket = await connect();

    const request = await asked(socket, 'question');
    expect(request.payload).toMatchObject({ handledBy: { workflowName: 'Architect' } });

    const resolved = await until(socket, 'permission.resolved');
    expect(resolved.payload).toMatchObject({
      via: 'workflow',
      answers: [{ questionId: 'q1', selected: [LITERAL] }],
    });
    const [run] = await waitFor('the run to end', runs, (rows) => rows[0]?.status === 'succeeded');
    const [step] = await stepsOf(run!.id);
    expect(step).toMatchObject({
      status: 'succeeded',
      output: { answeredBy: 'responder', confidence: 'high', why: expect.any(String) },
    });
    expect(scripted.record.outputFormats.length).toBeGreaterThan(0);
    // The turns of the responder are paid by its run.
    expect(Number(run!.cost_amount)).toBeGreaterThan(0);
  });

  it('hands `unsure` to the person, with no recommendation — S-80', async () => {
    await active(answering('responder-unsure-turn'));
    const socket = await connect();

    await asked(socket, 'question');
    const back = await until(socket, 'permission.handedOver');

    expect(back.payload).toMatchObject({ reason: 'unsure' });
    expect(back.payload).not.toHaveProperty('recommendation');
  });

  it('hands a doubtful answer to the person with what it would have chosen — S-79', async () => {
    await active(answering('responder-low-turn'));
    const socket = await connect();

    await asked(socket, 'question');
    const back = await until(socket, 'permission.handedOver');

    expect(back.payload).toMatchObject({
      reason: 'lowConfidence',
      recommendation: {
        answers: [{ questionId: 'q1', selected: ['Frame it as a starting point'] }],
        confidence: 'low',
      },
    });
  });

  it('hands an output out of its schema to the person, and the step fails — S-81', async () => {
    await active(answering('responder-invalid-turn'));
    const socket = await connect();

    await asked(socket, 'question');
    const back = await until(socket, 'permission.handedOver');

    expect(back.payload).toMatchObject({ reason: 'invalidOutput' });
    const [run] = await waitFor('the run to fail', runs, (rows) => rows[0]?.status === 'failed');
    expect((await stepsOf(run!.id))[0]).toMatchObject({ error: { kind: 'invalidOutput' } });
  });

  it('approves the plan a sure reviewer approved, and approves no tool after it — S-86, S-89', async () => {
    await active(reviewing('reviewer-approve-turn'));
    const socket = await connect();

    await asked(socket, 'plan');
    const resolved = await until(socket, 'permission.resolved');

    expect(resolved.payload).toMatchObject({ decision: 'allow', via: 'workflow' });
    await waitFor(
      'the mode',
      () => Promise.resolve(scripted.record.modes),
      (modes) => modes.includes('acceptEdits'),
    );
    // The plan approved, the command the agent runs next is still the person's to allow.
    const next = await until(socket, 'permission.requested');
    expect(next.payload).not.toHaveProperty('handledBy');
    expect((next.payload?.['interaction'] as { kind?: string } | undefined)?.kind).not.toBe('plan');
  });

  it('refuses the plan with the reviewer`s reason, which the agent receives — S-87', async () => {
    await active(reviewing('reviewer-reject-turn'));
    const socket = await connect();

    const request = await asked(socket, 'plan');
    const resolved = await until(socket, 'permission.resolved');

    expect(resolved.payload).toMatchObject({ decision: 'deny', via: 'workflow' });
    const requestId = String(request.payload?.['requestId']);
    const verdicts = await waitFor(
      'the SDK to be answered',
      () =>
        Promise.resolve(scripted.record.verdicts.filter((each) => each.requestId === requestId)),
      (found) => found.length > 0,
    );
    expect(JSON.stringify(verdicts[0]?.result)).toContain('run');
  });
});
