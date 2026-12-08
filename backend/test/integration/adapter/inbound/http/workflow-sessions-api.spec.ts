import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { CloseSessionUseCase, SessionRegistry } from '@application/session';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { SUBJECT } from '../../../../support/app/test-app';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/**
 * The session actions of the workflow against the real application — the session module, the
 * Claude adapter over the scripted SDK, the facts on the bus (plan 32, B-25, B-26).
 */
describe('the sessions a run opens', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    // Two slots: what the capacity of the installation is checked against (S-132, S-254).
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
  });

  const session = (extra = '', prompt = '[fixture:text-turn] avalie') =>
    `  judge:\n    action: session.start\n    workspace: ${w.root}\n    prompt: "${prompt}"\n    permissions: rules-then-human\n${extra}`;
  const SCHEMA = '    output:\n      schema:\n        verdict: { type: enum, enum: [ok, bad] }\n';
  const live = () => w.harness.app.get(SessionRegistry).all();

  it('opens with the run as origin, answers with the turn, and closes after — S-128, S-129', async () => {
    const runId = await w.start(workflowText('Sessao', session()));
    const run = await w.settled(runId, 'succeeded');
    const output = run.steps[0]?.output as Record<string, unknown>;

    expect(output['sessionId']).toEqual(expect.any(String));
    expect(output['conversation']).toMatchObject({ engine: 'claude', id: expect.any(String) });
    expect(typeof output['text']).toBe('string');
    expect(run.sessions).toBe(1);
    expect(w.record.prompts.at(-1)).toContain('avalie');
    const origins = await w.query<{ workflow_run_id: string | null }>(
      sql`SELECT workflow_run_id FROM session_origins WHERE workflow_run_id = ${runId}`,
    );
    expect(origins).toHaveLength(1);
    expect(live()).toHaveLength(0);
  });

  it('passes the schema as outputFormat, and gives the structured output back — S-124', async () => {
    w.script.structuredOutput = { verdict: 'ok' };
    const runId = await w.start(workflowText('Estruturada', session(SCHEMA)));
    const run = await w.settled(runId, 'succeeded');

    expect(w.record.options?.outputFormat).toEqual({
      type: 'json_schema',
      schema: {
        type: 'object',
        properties: { verdict: { type: 'string', enum: ['ok', 'bad'] } },
        required: ['verdict'],
        additionalProperties: false,
      },
    });
    expect(run.steps[0]?.output).toMatchObject({ structured: { verdict: 'ok' } });
  });

  it('fails the step with invalidOutput when the output does not hold, retry offered — S-125, S-126', async () => {
    w.script.structuredOutput = { verdict: 'maybe' };
    const bad = await w.settled(await w.start(workflowText('Ruim', session(SCHEMA))), 'failed');
    expect(bad.steps[0]?.error).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'verdict' },
    });

    w.script.structuredOutput = 'retriesExhausted';
    const gaveUp = await w.settled(
      await w.start(workflowText('Desistiu', session(SCHEMA))),
      'failed',
    );
    expect(gaveUp.steps[0]?.error).toMatchObject({ kind: 'invalidOutput', params: { field: '$' } });
    expect(gaveUp.steps[0]?.error?.['remediations']).toContain('retry');
  });

  describe('the recordings of a structured output — plan 32, B-44', () => {
    const REVIEW_SCHEMA =
      '    output:\n      schema:\n        verdict: { enum: [approved, changes-requested] }\n        summary: { type: text }\n';
    const FORMAT = {
      type: 'json_schema',
      schema: {
        type: 'object',
        properties: {
          verdict: { type: 'string', enum: ['approved', 'changes-requested'] },
          summary: { type: 'string' },
        },
        required: ['verdict', 'summary'],
        additionalProperties: false,
      },
    };

    it('records the outputFormat each run was opened with, and replays the structured output of the recording — S-220', async () => {
      const before = w.record.outputFormats.length;
      const runId = await w.start(
        workflowText(
          'Gravada',
          session(REVIEW_SCHEMA, '[fixture:structured-output-turn] revise {{ run.id }}'),
        ),
      );
      const run = await w.settled(runId, 'succeeded');
      await w.settled(await w.start(workflowText('Sem esquema', session())), 'succeeded');

      expect(w.record.outputFormats.slice(before)).toEqual([FORMAT, null]);
      expect(run.steps[0]?.output).toMatchObject({
        structured: { verdict: 'approved', summary: 'The change holds.' },
      });
    });

    it('gives the next recording of a sequence to the same prompt: invalidOutput, then retry succeeds — S-220, S-225', async () => {
      const prompt =
        '[fixtures:structured-output-invalid-turn,structured-output-turn] revise {{ run.id }}';
      const runId = await w.start(workflowText('Retentada', session(REVIEW_SCHEMA, prompt)));
      const failed = await w.settled(runId, 'failed');
      expect(failed.steps[0]?.error).toMatchObject({
        kind: 'invalidOutput',
        params: { field: '$' },
      });

      await w
        .http()
        .post(`/workflow-runs/${runId}/remediations`)
        .set(w.auth())
        .send({ error: failed.steps[0]?.seq, action: 'retry' })
        .expect(202);
      const run = await w.settled(runId, 'succeeded');

      expect(run.steps.map((entry) => [entry.step, entry.attempt, entry.status])).toEqual([
        ['judge', 1, 'failed'],
        ['judge', 2, 'succeeded'],
      ]);
      expect(run.steps[1]?.output).toMatchObject({ structured: { verdict: 'approved' } });
    });

    it('reads a field of the structured output as steps.<step>.output.<field>, going back while it asks for changes — §6.1, maxVisits', async () => {
      const prompt =
        '[fixtures:structured-output-changes-turn,structured-output-turn] revise {{ run.id }}';
      const loop =
        '    maxVisits: 3\n    next:\n      - when: { steps.judge.output.verdict: { equals: approved } }\n        goto: tell\n      - goto: judge\n  tell:\n    action: notify\n    message: aprovada\n';
      const runId = await w.start(workflowText('Laço', session(`${REVIEW_SCHEMA}${loop}`, prompt)));
      const run = await w.settled(runId, 'succeeded');

      expect(run.steps.map((entry) => [entry.step, entry.visit, entry.status])).toEqual([
        ['judge', 1, 'succeeded'],
        ['judge', 2, 'succeeded'],
        ['tell', 1, 'succeeded'],
      ]);
    });
  });

  it('goes on at once with waitFor none, the session left alive — S-130', async () => {
    const runId = await w.start(workflowText('Solta', session('    waitFor: none\n')));
    const run = await w.settled(runId, 'succeeded');

    expect(run.steps[0]?.output).toMatchObject({ text: null });
    expect(live()).toHaveLength(1);
  });

  it('fails with sessionFailed when the engine’s stream breaks — S-133', async () => {
    w.script.failWith = new Error('the CLI died');
    const run = await w.settled(await w.start(workflowText('Quebra', session())), 'failed');

    expect(run.steps[0]?.error).toMatchObject({ kind: 'sessionFailed' });
  });

  it('counts the sessions of parallel runs in the installation, the third waiting a slot — S-132, S-254', async () => {
    const { id } = await w.activate(
      workflowText(
        'Paralelo',
        session('    waitFor: none\n'),
        'limits: { concurrency: parallel, maxParallel: 3 }',
      ),
    );
    const first = await w.runOf(id);
    const second = await w.runOf(id);
    await w.settled(first, 'succeeded');
    await w.settled(second, 'succeeded');
    const third = await w.runOf(id);
    let waiting = await w.until(
      third,
      (run) => run.wait?.kind === 'capacity',
      'waiting for a slot',
    );

    expect(waiting.steps[0]?.waitingFor).toBe('capacity');
    expect(live()).toHaveLength(2);

    const sessionId = (await w.read(first)).steps[0]?.session?.id as string;
    await w.harness.app.get(CloseSessionUseCase).execute(sessionId, UserId.create(SUBJECT));
    waiting = await w.settled(third, 'succeeded');
    expect(waiting.sessions).toBe(1);
    expect(w.harness.app.get(SessionRegistry).find(SessionId.create(sessionId))).toBeNull();
  });
});
