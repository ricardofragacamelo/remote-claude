import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type { Envelope } from '@remote-claude/contracts';

import { CloseSessionUseCase, SessionRegistry } from '@application/session';
import { UserId } from '@domain/auth';
import { SUBJECT } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { waitFor } from '../../../../support/app/wait-for';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const DECIDE =
  '  ask:\n    action: decision.request\n    title: Seguir?\n    questions:\n      - prompt: Seguimos?\n        options: [Sim, Não]\n  tell: { action: notify, message: m }\n';

/**
 * The controls of a run, its live channel and the routes that read it, against the real application
 * (plan 32, B-29, B-30).
 */
describe('controlling and watching a run', () => {
  let w: WorkflowApp;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    for (const socket of open) {
      socket.close();
    }
    await w.stop();
  });

  beforeEach(async () => {
    for (const live of w.harness.app.get(SessionRegistry).all()) {
      await w.harness.app
        .get(CloseSessionUseCase)
        .execute(live.session.id.value, UserId.create(SUBJECT));
    }
    await w.reset();
    await w.http().put('/workflows/pause').set(w.auth()).send({ paused: false }).expect(200);
  });

  const control = (runId: string, verb: string) =>
    w.http().post(`/workflow-runs/${runId}/${verb}`).set(w.auth()).send({});
  const waitingDecision = async () => {
    const runId = await w.start(workflowText('Controle', DECIDE));
    await w.until(runId, (run) => run.wait?.kind === 'decision', 'waiting for the decision');
    return runId;
  };
  const answer = async () => {
    const box = await w.http().get('/decisions').set(w.auth()).expect(200);
    await w
      .http()
      .post(`/decisions/${String(box.body.items[0].id)}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'q1', selected: ['o1'] }] })
      .expect(200);
  };

  describe('the controls — B-29', () => {
    it('pauses at the safe point and resumes from there, each control in the run — S-146', async () => {
      const runId = await waitingDecision();
      const paused = await control(runId, 'pause').expect(202);
      expect(paused.body).toMatchObject({
        applied: true,
        run: { status: 'waiting', position: { hold: { kind: 'pause', by: 'person' } } },
      });

      await answer();
      await w.settled(runId, 'paused');
      expect((await w.read(runId)).steps.map((entry) => entry.step)).toEqual(['ask']);

      await control(runId, 'resume').set({ 'x-install-id': 'not-a-device' }).expect(202);
      const run = await w.settled(runId, 'succeeded');
      expect(run.remediations.map((entry) => entry.action)).toEqual(['pause', 'resume']);
      const trail = await w.query<{ kind: string }>(
        sql`SELECT kind FROM audit_events WHERE kind = 'workflow.controlled'`,
      );
      expect(trail).toHaveLength(2);
    });

    it('stops at the safe point, and continue takes it up at the next step — S-147', async () => {
      const runId = await waitingDecision();
      await control(runId, 'stop').expect(202);
      await answer();
      expect((await w.settled(runId, 'stopped')).position?.['step']).toBe('tell');

      await control(runId, 'continue').expect(202);
      const run = await w.settled(runId, 'succeeded');
      expect(run.steps.map((entry) => entry.step)).toEqual(['ask', 'tell']);
    });

    it('aborts at once: the session interrupted, the step cancelled — S-148', async () => {
      const runId = await w.start(
        workflowText(
          'Abortar',
          `  work:\n    action: session.start\n    workspace: ${w.root}\n    prompt: "[fixture:text-turn] [hold] trabalhe"\n    permissions: rules-then-human\n`,
        ),
      );
      await w.until(runId, (run) => run.wait?.kind === 'turn', 'waiting for the turn');
      const interrupts = w.record.interrupts;
      const aborted = await control(runId, 'abort').expect(202);

      expect(aborted.body.run.status).toBe('stopped');
      expect((await w.read(runId)).steps[0]?.status).toBe('cancelled');
      expect(w.record.interrupts).toBe(interrupts + 1);
    });

    it('puts guidance into the session in course, kept out of the log — S-149', async () => {
      const runId = await w.start(
        workflowText(
          'Orientar',
          `  work:\n    action: session.start\n    workspace: ${w.root}\n    prompt: "[fixture:text-turn] [hold] trabalhe"\n    permissions: rules-then-human\n`,
        ),
      );
      await w.until(runId, (run) => run.wait?.kind === 'turn', 'waiting for the turn');
      await w
        .http()
        .post(`/workflow-runs/${runId}/guidance`)
        .set(w.auth())
        .send({ text: 'use-o-webp-secreto', target: 'current' })
        .expect(202);

      expect((await w.read(runId)).steps[0]?.guidance).toBe('use-o-webp-secreto');
      expect(JSON.stringify(w.harness.log.lines)).not.toContain('use-o-webp-secreto');
      await w
        .http()
        .post(`/workflow-runs/${runId}/guidance`)
        .set(w.auth())
        .send({ text: 'x', target: 'nextItem' })
        // A run with no loop has no next batch to tell (plan 34, B-17).
        .expect(400);
    });

    it('ends coherent with pause and stop at once from two screens — S-150', async () => {
      const runId = await waitingDecision();
      const [paused, stopped] = await Promise.all([
        control(runId, 'pause'),
        control(runId, 'stop'),
      ]);

      // The two are taken in line, in whatever order they arrive: the stop always applies; the
      // pause does too when it came first, and is refused as not applying to a run already
      // stopping when it came second — each screen told its own result (plan 40, cycle 15).
      expect(stopped.status).toBe(202);
      const pauseApplied = paused.status === 202;
      expect([
        [202, 'applied'],
        [409, 'WORKFLOW_RUN_STATE_CONFLICT'],
      ]).toContainEqual([paused.status, pauseApplied ? 'applied' : paused.body.error.code]);

      await answer();
      expect((await w.settled(runId, 'stopped')).remediations).toHaveLength(pauseApplied ? 2 : 1);
    });

    it('answers 202 changing nothing to the same control, 409 to one that does not apply — S-151', async () => {
      const runId = await waitingDecision();
      await control(runId, 'pause').expect(202);
      expect((await control(runId, 'pause').expect(202)).body.applied).toBe(false);
      await control(runId, 'resume').expect(202);
      await answer();
      await w.settled(runId, 'succeeded');

      const refused = await control(runId, 'resume').expect(409);
      expect(refused.body).toMatchObject({ error: { code: 'WORKFLOW_RUN_STATE_CONFLICT' } });
      await control(runId, 'skip').expect(400);
      await control('01JDS0000000000000000NONE', 'pause').expect(404);
    });

    it('takes new limits within the ceiling, and refuses past it — S-152', async () => {
      const runId = await waitingDecision();
      const raised = await w
        .http()
        .patch(`/workflow-runs/${runId}/limits`)
        .set(w.auth())
        .send({ maxSessions: 5, timeout: '3h' })
        .expect(202);
      expect(raised.body.applied).toBe(true);
      expect((await w.read(runId)).limits).toMatchObject({ maxSessions: 5, timeoutMs: 10_800_000 });

      const past = await w
        .http()
        .patch(`/workflow-runs/${runId}/limits`)
        .set(w.auth())
        .send({ maxSessions: 100_000 })
        .expect(400);
      expect(past.body).toMatchObject({
        error: { code: 'INVALID_INPUT', details: [{ field: 'maxSessions', rule: 'aboveCeiling' }] },
      });
      await w.http().patch(`/workflow-runs/${runId}/limits`).set(w.auth()).send({}).expect(400);
    });

    it('the global switch pauses every run at its safe point, and lifting it lets them go — S-153', async () => {
      const runId = await waitingDecision();
      await w.http().put('/workflows/pause').set(w.auth()).send({ paused: true }).expect(200);
      expect((await w.read(runId)).position?.['hold']).toEqual({ kind: 'pause', by: 'switch' });

      await answer();
      await w.settled(runId, 'paused');
      await w.http().put('/workflows/pause').set(w.auth()).send({ paused: false }).expect(200);
      await w.settled(runId, 'succeeded');
    });
  });

  describe('the live channel and the reads — B-30', () => {
    async function connect(subject = SUBJECT): Promise<TestSocket> {
      const socket = await TestSocket.open(w.harness.url);
      open.push(socket);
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

    /** The frames until [type] — or the error of the command. */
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

    it('sends a watched run its changes, on its own seq, in the shape of run@1 — S-154', async () => {
      const runId = await waitingDecision();
      const socket = await connect();
      socket.send(commandFrame('workflow.watch', { runId }));
      const [ack] = await until(socket, 'workflow.watching');
      const watchId = ack?.payload?.['watchId'];

      await answer();
      const frames = await until(socket, 'workflow.runUpdated');
      const stepped = await until(socket, 'workflow.stepUpdated');

      expect(frames.at(-1)?.payload).toMatchObject({ watchId, run: { id: runId } });
      expect(stepped.at(-1)?.payload).toMatchObject({ watchId, runId, step: { step: 'ask' } });
      expect(typeof frames.at(-1)?.seq).toBe('number');
    });

    it('a watch of every run hears the user’s, never another person’s — S-155', async () => {
      const mine = await connect();
      mine.send(commandFrame('workflow.watch', {}));
      await until(mine, 'workflow.watching');
      const theirs = await connect('auth|someone-else');
      theirs.send(commandFrame('workflow.watch', {}));
      await until(theirs, 'workflow.watching');

      const runId = await waitingDecision();
      const heard = await until(mine, 'workflow.runUpdated');
      expect(heard.at(-1)?.payload).toMatchObject({ run: { id: runId } });

      theirs.send(commandFrame('workflow.unwatch', { watchId: 'nothing' }));
      const next = await until(theirs, 'command.accepted');
      expect(next.map((frame) => frame.type)).toEqual(['command.accepted']);
    });

    it('refuses to watch the run of somebody else — S-156', async () => {
      const runId = await waitingDecision();
      const theirs = await connect('auth|someone-else');
      theirs.send(commandFrame('workflow.watch', { runId }));
      const [refusal] = await until(theirs, 'workflow.watching');

      expect(refusal?.kind).toBe('error');
      expect(refusal?.payload).toMatchObject({ code: 'FORBIDDEN' });
    });

    it('replays nothing after reconnecting: the client reads the run again — S-157', async () => {
      const runId = await waitingDecision();
      const first = await connect();
      first.send(commandFrame('workflow.watch', { runId }));
      await until(first, 'workflow.watching');
      first.close();
      await answer();
      await w.settled(runId, 'succeeded');

      const again = await connect();
      again.send(commandFrame('workflow.watch', { runId }));
      const frames = await until(again, 'workflow.watching');
      expect(frames.map((frame) => frame.type)).toEqual(['workflow.watching']);

      const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);
      expect(record.body).toMatchObject({
        format: 'remote-claude/run@1',
        id: runId,
        status: 'succeeded',
        workflow: { name: 'Controle', version: 1, hash: expect.stringMatching(/^sha256:/) },
        counts: { steps: 2, decisions: 1, remediations: 0, errors: 0 },
        decisions: [{ step: 'ask', title: 'Seguir?', status: 'answered', by: 'user', from: 'web' }],
      });
      const page = await w
        .http()
        .get('/workflow-runs')
        .query({ status: 'succeeded', limit: 10 })
        .set(w.auth())
        .expect(200);
      expect(page.body.items.map((item: { id: string }) => item.id)).toEqual([runId]);
      const ofWorkflow = await w
        .http()
        .get('/workflow-runs')
        .query({ workflowId: (await w.read(runId)).workflowId })
        .set(w.auth())
        .expect(200);
      expect(ofWorkflow.body.items).toHaveLength(1);
      await w.http().get('/workflow-runs/01JDS0000000000000000NONE').set(w.auth()).expect(404);
      await w.http().get('/workflow-runs').query({ limit: 0 }).set(w.auth()).expect(400);
    });

    it('an unwatch twice is acknowledged twice, the watch gone at the first — S-158', async () => {
      const socket = await connect();
      socket.send(commandFrame('workflow.watch', {}));
      const [ack] = await until(socket, 'workflow.watching');
      const watchId = ack?.payload?.['watchId'];
      socket.send(commandFrame('workflow.unwatch', { watchId }));
      await until(socket, 'command.accepted');
      socket.send(commandFrame('workflow.unwatch', { watchId }));
      await until(socket, 'command.accepted');

      await waitingDecision();
      socket.send(commandFrame('workflow.watch', { runId: 'run-that-is-not' }));
      const frames = await until(socket, 'workflow.watching');
      expect(frames.map((frame) => frame.type)).not.toContain('workflow.runUpdated');
    });

    it('says a change of a workflow to a watch of every run', async () => {
      const socket = await connect();
      socket.send(commandFrame('workflow.watch', {}));
      await until(socket, 'workflow.watching');
      await w.activate(workflowText('Mudou', '  tell: { action: notify, message: m }\n'));
      const frames = await until(socket, 'workflow.definitionChanged');
      expect(frames.at(-1)?.payload).toMatchObject({ change: 'saved', version: 1 });
      await waitFor(
        'the activation said',
        async () => (await until(socket, 'workflow.definitionChanged')).at(-1)?.payload,
        (payload) => payload?.['change'] === 'activated',
      );
    });
  });
});
