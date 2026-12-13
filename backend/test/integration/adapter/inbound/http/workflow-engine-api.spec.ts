import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import request from 'supertest';

import {
  WorkflowActionRegistry,
  WorkflowBootRecovery,
  WorkflowRunExecutor,
  WorkflowRunWatchers,
} from '@application/workflow';
import type { ActionContext, ActionHandler, ActionOutcome, StoredRun } from '@application/workflow';
import { WORKFLOW_RUN_REPOSITORY } from '@application/workflow';
import type { WorkflowRunRepository } from '@application/workflow';
import { WORKFLOW_RUN_FINISHED } from '@adapter/outbound/workflow/run-engine.adapters';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';
import { waitFor } from '../../../../support/app/wait-for';

/** The action these tests drive, by the name of the step: what each start comes to. */
class ScriptedNotify implements ActionHandler {
  readonly action = 'notify';
  readonly starts: ActionContext[] = [];
  script: (context: ActionContext, call: number) => ActionOutcome | Promise<ActionOutcome> =
    () => ({
      kind: 'succeeded',
      output: { done: true },
    });

  start(context: ActionContext): Promise<ActionOutcome> {
    this.starts.push(context);
    return Promise.resolve(this.script(context, this.starts.length));
  }
}

const SECRET_PROMPT = 'texto-secreto-do-prompt';

function flow(steps: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: Motor\ntrigger: { on: manual }\n${head}\nsteps:\n${steps}\n`;
}

const TWO = '  a: { action: notify, message: m }\n  b: { action: notify, message: n }';

const waitTurn = (reference: string): ActionOutcome => ({
  kind: 'waiting',
  wait: { kind: 'turn', reference },
  session: { id: reference, conversation: { engine: 'claude', id: 'conv-1' }, title: null },
  prompt: SECRET_PROMPT,
});

/**
 * The engine against the real application — the executor over PostgreSQL, the bus, the trail, the
 * notices and the route of the remediations (plan 32, B-19…B-24). The actions are a scripted
 * handler put in place of `notify` in the real registry.
 */
describe('the engine of the workflows', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let notify: ScriptedNotify;
  let original: ActionHandler | null;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
    notify = new ScriptedNotify();
    original = harness.app.get(WorkflowActionRegistry).replace(notify);
  });

  afterAll(async () => {
    if (original !== null) {
      harness.app.get(WorkflowActionRegistry).replace(original);
    }
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    await truncated(
      harness,
      sql`TRUNCATE TABLE "workflows", "workflow_runs", "workflow_settings", "audit_events", "notifications" CASCADE`,
    );
    notify.starts.length = 0;
    notify.script = () => ({ kind: 'succeeded', output: { done: true } });
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const auth = () => ({ authorization: `Bearer ${token}` });
  const runs = () => harness.app.get<WorkflowRunRepository>(WORKFLOW_RUN_REPOSITORY);
  const read = async (runId: string) => (await runs().read(runId, null)) as StoredRun;
  const query = async <T extends Record<string, unknown>>(text: ReturnType<typeof sql>) =>
    (await harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db.execute<T>(text)).rows;

  async function start(text: string): Promise<string> {
    const created = await http().post('/workflows').set(auth()).send({ yaml: text }).expect(201);
    const id = created.body.id as string;
    await http()
      .post(`/workflows/${id}/activation`)
      .set(auth())
      .send({ version: 1, contentHash: created.body.latest.head.contentHash })
      .expect(200);
    const run = await http()
      .post(`/workflows/${id}/runs`)
      .set(auth())
      .send({ inputs: {} })
      .expect(202);
    return run.body.runId as string;
  }

  async function settled(runId: string, status: string): Promise<StoredRun> {
    await waitFor(
      `run ${runId} ${status}`,
      () => read(runId),
      (run) => run.status === status,
      10_000,
    );
    return read(runId);
  }

  it('takes a run admitted through its steps, each one a row of the timeline — S-89, S-95', async () => {
    const run = await settled(await start(flow(TWO)), 'succeeded');

    expect(run.steps.map((entry) => [entry.seq, entry.step, entry.status, entry.output])).toEqual([
      [1, 'a', 'succeeded', { done: true }],
      [2, 'b', 'succeeded', { done: true }],
    ]);
    expect(run.steps.every((entry) => entry.startedAt !== null && entry.finishedAt !== null)).toBe(
      true,
    );
    expect(run.finishedAt).not.toBeNull();
  });

  it('leaves the step failed, never pending, when its handler throws — S-96', async () => {
    notify.script = () => {
      throw new Error('the session did not open');
    };
    const run = await settled(await start(flow(TWO)), 'failed');

    expect(run.steps).toHaveLength(1);
    expect(run.steps[0]).toMatchObject({
      status: 'failed',
      error: { kind: 'sessionFailed', open: true },
    });
  });

  it('runs a step once though the run is driven from three places at once — S-97', async () => {
    notify.script = () => waitTurn('01JDS0000000000000000000S1');
    const runId = await start(flow(TWO));
    const executor = harness.app.get(WorkflowRunExecutor);
    await Promise.all([executor.advance(runId), executor.advance(runId), executor.advance(runId)]);
    await settled(runId, 'waiting');

    expect(notify.starts).toHaveLength(1);
    expect(await query(sql`SELECT kind, reference FROM workflow_waits`)).toEqual([
      { kind: 'turn', reference: '01JDS0000000000000000000S1' },
    ]);
  });

  it('waits in the database and wakes with the turn of its session on the bus, with its cost — S-98, S-99, S-102', async () => {
    const session = '01JDS0000000000000000000S2';
    notify.script = (_context, call) =>
      call === 1 ? waitTurn(session) : { kind: 'succeeded', output: {} };
    const runId = await start(flow(TWO));
    await settled(runId, 'waiting');

    harness.app.get(EventEmitter2).emit('session.turnCompleted', {
      name: 'session.turnCompleted',
      eventId: 'turn-1',
      at: new Date(),
      session: {
        id: session,
        userId: SUBJECT,
        workspace: '/srv',
        engine: 'claude',
        conversation: null,
        origin: 'workflow',
        workflowRunId: runId,
        item: null,
        depth: 1,
      },
      turn: { turnId: 't1', outcome: 'success', costUsd: '0.42', durationMs: 5, structured: null },
      lastMessage: 'feito',
    });
    const run = await settled(runId, 'succeeded');

    expect(run.costAmount).toBe('0.420000000');
    expect(run.steps[0]).toMatchObject({
      cost: '0.420000000',
      status: 'succeeded',
      prompt: SECRET_PROMPT,
    });
    expect(await query(sql`SELECT count(*)::int AS n FROM workflow_waits`)).toEqual([{ n: 0 }]);
  });

  it('interrupts a run whose session died with the process, once, however often it recovers — S-108, S-110', async () => {
    notify.script = () => waitTurn('01JDS0000000000000000000S3');
    const runId = await start(flow(TWO));
    await settled(runId, 'waiting');

    const recovery = harness.app.get(WorkflowBootRecovery);
    await recovery.recover();
    await recovery.recover();
    const run = await read(runId);

    expect(run.status).toBe('interrupted');
    expect(run.steps).toHaveLength(1);
    expect(run.steps[0]?.error).toMatchObject({
      kind: 'interrupted',
      open: true,
      remediations: ['resumeConversation', 'retry', 'stop'],
    });
  });

  describe('the remediations, through the route — B-23', () => {
    async function failedRun(): Promise<string> {
      notify.script = (_context, call) =>
        call === 1
          ? { kind: 'failed', error: { kind: 'sessionFailed' } }
          : { kind: 'succeeded', output: {} };
      const runId = await start(flow(TWO, 'notifyOn: [runFailed, runFinished]'));
      await settled(runId, 'failed');
      return runId;
    }

    const remedy = (runId: string, body: Record<string, unknown>, from?: string) =>
      http()
        .post(`/workflow-runs/${runId}/remediations`)
        .set({ ...auth(), ...(from === undefined ? {} : { 'x-install-id': from }) })
        .send(body);

    it('retries, back to running in the same record, and the trail says who and from where — S-112, S-118', async () => {
      const runId = await failedRun();
      const answer = await remedy(runId, { error: 1, action: 'retry' }).expect(202);

      expect(answer.body).toMatchObject({ applied: true, run: { id: runId, status: 'running' } });
      const run = await settled(runId, 'succeeded');
      expect(run.remediations).toMatchObject([{ action: 'retry', by: SUBJECT, from: 'web' }]);

      const trail = await query<{
        kind: string;
        subject_id: string;
        details: Record<string, unknown>;
      }>(sql`SELECT kind, subject_id, details FROM audit_events ORDER BY at, id`);
      expect(trail.map((row) => row.kind)).toEqual([
        'workflow.activated',
        'workflow.triggered',
        'workflow.remediated',
      ]);
      expect(trail[1]?.details).toMatchObject({ from: 'web', runId });
      expect(trail[2]).toMatchObject({
        subject_id: runId,
        details: { action: 'retry', from: 'web' },
      });
    });

    it('refuses a raised limit past the installation with 400 — S-113', async () => {
      notify.script = () => waitTurn('01JDS0000000000000000000S4');
      const runId = await start(flow(TWO, 'limits: { maxSessions: 2 }'));
      await settled(runId, 'waiting');
      const executor = harness.app.get(WorkflowRunExecutor);
      const loaded = await executor.loaded(runId);
      await executor.exclusive(runId, () =>
        executor.haltCurrent(loaded!.run, loaded!.definition, 'failed', {
          kind: 'limitExceeded',
          params: { limit: 'maxSessions', max: 2 },
        }),
      );

      const refused = await remedy(runId, {
        error: 1,
        action: 'raiseLimitAndContinue',
        value: 100_000,
      }).expect(400);
      expect(refused.body.error).toMatchObject({ code: 'INVALID_INPUT' });
      await remedy(
        runId,
        { error: 1, action: 'raiseLimitAndContinue', value: 3 },
        'install-1',
      ).expect(202);
      expect((await read(runId)).limits['maxSessions']).toBe(3);
    });

    it('stops, keeping what was done — S-115', async () => {
      const runId = await failedRun();
      const answer = await remedy(runId, { error: 1, action: 'stop' }).expect(202);

      expect(answer.body.run).toMatchObject({ status: 'stopped', position: null });
      expect((await read(runId)).steps).toHaveLength(1);
    });

    it('answers 409 with who remedied it, and 404 for a run that is not theirs — S-116', async () => {
      const runId = await failedRun();
      await remedy(runId, { error: 1, action: 'raiseLimitAndContinue', value: 1 }).expect(409);
      await remedy(runId, { error: 1, action: 'stop' }).expect(202);
      const stale = await remedy(runId, { error: 1, action: 'retry' }).expect(409);

      expect(stale.body.error).toMatchObject({
        code: 'WORKFLOW_REMEDIATION_STALE',
        // Who, from where, when and with what (plan 34, S-191).
        params: { from: 'web', action: 'stop', at: expect.any(String) },
      });
      expect(typeof stale.body.error.params.by).toBe('string');
      await remedy('nope', { error: 1, action: 'stop' }).expect(404);
      await remedy(runId, { error: 0, action: 'stop' }).expect(400);
    });

    it('lets one of two remediations at the same instant apply; the other gets 409 — S-117', async () => {
      const runId = await failedRun();
      const answers = await Promise.all([
        remedy(runId, { error: 1, action: 'stop' }),
        remedy(runId, { error: 1, action: 'stop' }),
      ]);

      expect(answers.map((answer) => answer.status).sort()).toEqual([202, 409]);
      expect((await read(runId)).remediations).toHaveLength(1);
    });
  });

  it('keeps the notices of notifyOn in the centre, and says the end once on the bus — S-120, S-122', async () => {
    const ends: unknown[] = [];
    const bus = harness.app.get(EventEmitter2);
    const listener = (event: unknown) => ends.push(event);
    bus.on(WORKFLOW_RUN_FINISHED, listener);
    const runId = await start(flow(TWO, 'notifyOn: [runStarted, runFinished]'));
    await settled(runId, 'succeeded');
    await harness.app.get(WorkflowRunExecutor).advance(runId);
    bus.off(WORKFLOW_RUN_FINISHED, listener);

    await waitFor(
      'two notices kept',
      () =>
        query<{ message_key: string; params: Record<string, unknown> }>(
          sql`SELECT message_key, params FROM notifications ORDER BY created_at`,
        ),
      (rows) => rows.length === 2,
      10_000,
    );
    const kept = await query<{ message_key: string; params: Record<string, unknown> }>(
      sql`SELECT message_key, params FROM notifications ORDER BY message_key`,
    );
    expect(kept).toEqual([
      { message_key: 'notification.workflow.runFinished', params: { workflow: 'Motor', steps: 2 } },
      { message_key: 'notification.workflow.runStarted', params: { workflow: 'Motor', steps: 0 } },
    ]);
    expect(ends.filter((event) => (event as { runId: string }).runId === runId)).toHaveLength(1);
  });

  it('says nothing of a push while a screen watches the run, keeping it in the centre — S-121', async () => {
    const watchers = harness.app.get(WorkflowRunWatchers);
    watchers.watch('connection-1', 'watch-1', SUBJECT, null);
    try {
      const runId = await start(flow(TWO, 'notifyOn: [runFinished]'));
      await settled(runId, 'succeeded');
      await waitFor(
        'the notice logged',
        () =>
          Promise.resolve(
            harness.log.withOp('push.send').filter((line) => line['runId'] === runId),
          ),
        (lines) => lines.length > 0,
        10_000,
      );
      const line = harness.log.withOp('push.send').find((entry) => entry['runId'] === runId);
      expect(line).toMatchObject({ silenced: true, pushed: 0 });
    } finally {
      watchers.drop('connection-1');
    }
  });

  it('logs every edge in debug with ids and states, and never a prompt or the text — S-119', async () => {
    notify.script = (_context, call) =>
      call === 1 ? waitTurn('01JDS0000000000000000000S5') : { kind: 'succeeded', output: {} };
    const runId = await start(flow(TWO));
    await settled(runId, 'waiting');

    const ops = new Set(
      harness.log.lines.filter((line) => line['runId'] === runId).map((line) => line['op']),
    );
    expect([...ops]).toEqual(
      expect.arrayContaining(['workflow.admission', 'workflow.transition', 'workflow.action']),
    );
    const everything = JSON.stringify(harness.log.lines);
    expect(everything).not.toContain(SECRET_PROMPT);
    expect(everything).not.toContain('action: notify, message: m');
  });
});
