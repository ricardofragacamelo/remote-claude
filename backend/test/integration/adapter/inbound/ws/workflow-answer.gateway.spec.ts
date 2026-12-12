import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type { Envelope } from '@remote-claude/contracts';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import {
  AnswerAsWorkflowUseCase,
  HandOverToHumanUseCase,
  PermissionRegistry,
  PermissionSettlement,
  QUESTION_RESPONDER,
} from '@application/permission';
import type { QuestionResponders } from '@application/permission';
import { CLOCK } from '@application/shared';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { waitFor } from '../../../../support/app/wait-for';
import { ANSWERER, FakeQuestionResponder } from '../../../../support/fakes/fake-question-responder';

/** The person's deadline of a question in this suite — what starts at the hand-over. */
const QUESTION_TIMEOUT_MS = 4_000;

/** The labels the recorded `AskUserQuestion` of `plan-turn` offers, in order. */
const LITERAL = "Describe only what's true (Recommended)";

/**
 * A question of the agent a workflow takes (plan 35, F1), over the real socket and database: the card
 * marked, the workflow's answer settled as the person's would be, the hand-over with its
 * recommendation, and the trail of all three. The workflow itself is a scripted responder — the
 * module that implements it is F2's.
 */
describe('a question a workflow answers, over the socket', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let connection: DatabaseConnection;
  let root: string;
  let scripted: ReturnType<typeof scriptedSdk>;
  let responder: FakeQuestionResponder;
  let answers: AnswerAsWorkflowUseCase;
  let handOver: HandOverToHumanUseCase;
  const open: TestSocket[] = [];
  const started: { socket: TestSocket; sessionId: string }[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    connection = openDatabase(database.url);

    const allowlist = writeTestAllowlist([SUBJECT]);
    root = allowlist.root;
    scripted = scriptedSdk({ fixture: 'plan-turn' });

    harness = await startTestApp(
      database.url,
      identity,
      (builder) => builder.overrideProvider(QUERY_FACTORY).useValue(scripted.createQuery),
      allowlist,
      {
        RC_PERMISSION_TIMEOUT_MS: '60000',
        RC_QUESTION_TIMEOUT_MS: String(QUESTION_TIMEOUT_MS),
      },
    );
    responder = new FakeQuestionResponder();
    harness.app.get<QuestionResponders>(QUESTION_RESPONDER).use(responder);
    handOver = harness.app.get(HandOverToHumanUseCase);
    answers = new AnswerAsWorkflowUseCase(
      harness.app.get(PermissionRegistry),
      harness.app.get(PermissionSettlement),
      handOver,
      harness.app.get(CLOCK),
    );
  });

  afterEach(async () => {
    for (const { socket, sessionId } of started.splice(0)) {
      if (!socket.isOpen) {
        continue;
      }
      socket.send(commandFrame('session.close', { sessionId }));
      await until(socket, 'session.closed').catch(() => undefined);
    }
  });

  afterAll(async () => {
    for (const socket of open) {
      socket.close();
    }
    await harness.close();
    await connection.pool.end();
    await identity.stop();
    await database.stop();
  });

  async function connect(): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token: await identity.accessToken({ subject: SUBJECT }),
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

  async function asked(
    socket: TestSocket,
  ): Promise<{ sessionId: string; request: Envelope; requestId: string }> {
    socket.send(commandFrame('session.start', { workspacePath: root }));
    await socket.next();
    const sessionId = String((await until(socket, 'session.started')).payload?.['sessionId']);
    started.push({ socket, sessionId });
    socket.send(commandFrame('session.prompt', { sessionId, text: 'plan the readme' }));
    const request = await until(socket, 'permission.requested');
    return { sessionId, request, requestId: String(request.payload?.['requestId']) };
  }

  async function row(requestId: string) {
    const rows = await connection.db.execute<{
      status: string;
      via: string | null;
      resolved_by: string | null;
      handled_by: unknown;
      answered_by: unknown;
      recommendation: unknown;
      handed_over_reason: string | null;
    }>(
      sql`SELECT "status", "via", "resolved_by", "handled_by", "answered_by", "recommendation",
                 "handed_over_reason"
          FROM "permission_requests" WHERE "id" = ${requestId}`,
    );
    return rows.rows[0] ?? null;
  }

  async function facts(requestId: string) {
    const rows = await connection.db.execute<{ kind: string; details: Record<string, unknown> }>(
      sql`SELECT "kind", "details" FROM "audit_events" WHERE "subject_id" = ${requestId} ORDER BY "seq"`,
    );
    return rows.rows;
  }

  async function verdictsOf(requestId: string): Promise<unknown[]> {
    const found = await waitFor(
      'the SDK to be answered',
      () =>
        Promise.resolve(scripted.record.verdicts.filter((each) => each.requestId === requestId)),
      (verdicts) => verdicts.length > 0,
    );
    return found.map((each) => each.result);
  }

  const answerer = (requestId: string) => ({ ...ANSWERER, runId: `run-${requestId}` });

  it('marks the card as the workflow`s, records it, and replays it marked — S-38', async () => {
    const socket = await connect();
    responder.claims(ANSWERER, 60_000);

    const { sessionId, request, requestId } = await asked(socket);

    expect(request.payload).toMatchObject({
      requestId,
      handledBy: { workflowId: 'workflow-1', workflowName: 'deps' },
    });
    expect(await row(requestId)).toMatchObject({
      status: 'pending',
      handled_by: {
        workflowId: 'workflow-1',
        workflowName: 'deps',
        runId: 'run-1',
        step: 'answer',
      },
    });

    const reconnected = await connect();
    reconnected.send(commandFrame('session.attach', { sessionId }));
    await until(reconnected, 'session.attached');
    let replayed = await until(reconnected, 'permission.requested');
    while (replayed.payload?.['requestId'] !== requestId) {
      replayed = await until(reconnected, 'permission.requested');
    }
    expect(replayed.payload).toMatchObject({ handledBy: { workflowName: 'deps' } });
  });

  it('settles the workflow`s answer, which the agent receives, recorded and on the trail — S-18, S-39', async () => {
    const socket = await connect();
    responder.claims(answerer('a'), 60_000);
    const { request, requestId } = await asked(socket);

    const outcome = await answers.execute({
      requestId,
      answerer: answerer('a'),
      decision: 'allow',
      answers: [{ questionId: 'q1', selected: [LITERAL], other: null }],
    });

    expect(outcome.kind).toBe('answered');
    expect((await until(socket, 'permission.resolved')).payload).toMatchObject({
      requestId,
      decision: 'allow',
      auto: true,
      via: 'workflow',
      answeredBy: { workflowId: 'workflow-1', workflowName: 'deps', runId: 'run-a' },
    });
    expect(await verdictsOf(requestId)).toEqual([
      expect.objectContaining({
        behavior: 'allow',
        updatedInput: expect.objectContaining({
          answers: {
            [String(
              (request.payload?.['rawInput'] as { questions: { question: string }[] }).questions[0]
                ?.question,
            )]: LITERAL,
          },
        }),
      }),
    ]);
    expect(await row(requestId)).toMatchObject({
      status: 'resolved',
      via: 'workflow',
      resolved_by: expect.any(String),
      answered_by: { workflowId: 'workflow-1', runId: 'run-a', step: 'answer' },
    });
    const trail = await waitFor(
      'the trail',
      () => facts(requestId),
      (rows) => rows.length >= 2,
    );
    expect(trail.map((fact) => fact.kind)).toEqual([
      'permission.workflowClaimed',
      'permission.workflowAnswered',
    ]);
    expect(trail[1]?.details).toMatchObject({
      workflowName: 'deps',
      runId: 'run-a',
      decision: 'allow',
    });
    expect(JSON.stringify(trail)).not.toContain(LITERAL);
  });

  it('lets the person answer first, and the workflow`s answer is a no-op — S-24, S-27', async () => {
    const socket = await connect();
    responder.claims(answerer('b'), 60_000);
    const { requestId } = await asked(socket);

    socket.send(
      commandFrame('permission.resolve', {
        requestId,
        decision: 'allow',
        answers: [{ questionId: 'q1', selected: [LITERAL] }],
      }),
    );
    await until(socket, 'permission.resolved');

    const late = await answers.execute({
      requestId,
      answerer: answerer('b'),
      decision: 'allow',
      answers: [{ questionId: 'q1', selected: [LITERAL], other: null }],
    });

    expect(late.kind).toBe('answeredBefore');
    expect(await row(requestId)).toMatchObject({ via: null, answered_by: null });
  });

  it('hands back with the recommendation, then refuses by the person`s deadline — S-28, S-34, S-39', async () => {
    const socket = await connect();
    responder.claims(answerer('c'), 60_000);
    const { requestId } = await asked(socket);

    await handOver.execute({
      requestId,
      reason: 'lowConfidence',
      recommendation: {
        answers: [{ questionId: 'q1', selected: [LITERAL], other: null }],
        why: 'the readme says so',
        confidence: 'low',
      },
    });

    const back = await until(socket, 'permission.handedOver');
    expect(back.payload).toMatchObject({
      requestId,
      reason: 'lowConfidence',
      recommendation: { answers: [{ questionId: 'q1', selected: [LITERAL] }], confidence: 'low' },
    });
    expect(await row(requestId)).toMatchObject({
      handled_by: null,
      handed_over_reason: 'lowConfidence',
      recommendation: { confidence: 'low', why: 'the readme says so' },
    });

    const expired = await until(socket, 'permission.resolved');
    expect(expired.payload).toMatchObject({ requestId, decision: 'deny', auto: true });
    const trail = await facts(requestId);
    expect(trail.map((fact) => fact.kind)).toEqual([
      'permission.workflowClaimed',
      'permission.handedOver',
    ]);
    expect(trail[1]?.details).toMatchObject({ reason: 'lowConfidence', recommended: true });
    expect(JSON.stringify(trail)).not.toContain('the readme says so');
  });
});
