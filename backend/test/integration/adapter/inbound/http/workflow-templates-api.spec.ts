import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { NOTE } from '../../../../support/workflow/chained-flows';
import { startWorkflowApp } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** The models of the product against the real application (plan 34, F6). */
describe('the models of the product', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
  });

  const form = (extra: Record<string, unknown> = {}) => ({
    inputs: { spec: 'specs/a.md', batches: ['fase 1'] },
    workspace: w.root,
    autonomy: 'balanced',
    budgetUsd: 5,
    ...extra,
  });
  const run = (body: Record<string, unknown>, id = 'batches', key?: string) => {
    const request = w.http().post(`/workflow-templates/${id}/runs`).set(w.auth());
    return (key === undefined ? request : request.set('Idempotency-Key', key)).send(body);
  };

  it('lists the three models with their keys and forms — S-167', async () => {
    const listed = await w.http().get('/workflow-templates').set(w.auth()).expect(200);

    expect(listed.body.templates.map((template: { id: string }) => template.id)).toEqual([
      'batches',
      'untilDone',
      'workItem',
    ]);
    expect(listed.body.templates[0]).toMatchObject({
      titleKey: 'workflow.template.batchesTitle',
      available: true,
      inputs: expect.arrayContaining([
        expect.objectContaining({
          name: 'spec',
          type: 'path',
          labelKey: 'workflow.template.inputSpec',
        }),
      ]),
    });
  });

  it('runs a model, never listed as the user’s, and the same key runs it once — S-168, S-164, S-173', async () => {
    const started = await run(form(), 'batches', 'chave-1').expect(202);
    const again = await run(form(), 'batches', 'chave-1').expect(202);

    expect(started.body.runId).toEqual(expect.any(String));
    expect(again.body.runId).toBe(started.body.runId);
    const mine = await w.http().get('/workflows').set(w.auth()).expect(200);
    expect(mine.body.items ?? mine.body.workflows ?? []).toEqual([]);
    const record = await w
      .http()
      .get(`/workflow-runs/${String(started.body.runId)}`)
      .set(w.auth())
      .expect(200);
    expect(record.body.inputs).toMatchObject({ spec: `${w.root}/specs/a.md` });
  });

  it('takes the agent of the run — model and effort beside the engine — and refuses one malformed (ADR-034)', async () => {
    await run(form({ engine: 'claude', model: 'opus', effort: 'high' }), 'batches').expect(202);
    expect((await run(form({ effort: 3 }), 'batches')).status).toBe(400);
    expect((await run(form({ model: '' }), 'batches')).status).toBe(400);
  });

  it('refuses a model it does not have, an engine without what it needs, a folder not allowed — S-169, S-166, S-172', async () => {
    const unknown = await run(form(), 'nope').expect(404);
    expect(unknown.body.error.code).toBe('WORKFLOW_TEMPLATE_UNKNOWN');
    const engine = await run(form({ engine: 'nope' })).expect(409);
    expect(engine.body.error.code).toBe('ENGINE_CAPABILITY_UNAVAILABLE');
    const folder = await run(form({ workspace: '/etc' })).expect(403);
    expect(folder.body.error.code).toBe('WORKSPACE_NOT_ALLOWED');
    const outside = await run(form({ inputs: { spec: '../../x', batches: ['a'] } })).expect(400);
    expect(outside.body.error.code).toBe('INVALID_INPUT');
  });

  it('runs without a budget nor a time, and refuses a budget that is no amount — S-170, S-171, S-264', async () => {
    const unbudgeted: Record<string, unknown> = { ...form() };
    delete unbudgeted['budgetUsd'];
    delete unbudgeted['timeout'];
    await run({ ...unbudgeted, commit: 'never' }).expect(202);
    for (const budgetUsd of [0, -1]) {
      const refused = await run(form({ budgetUsd })).expect(400);
      expect(JSON.stringify(refused.body.error)).toContain('budgetUsd');
    }
    const unread = await run(form({ timeout: 'soon' })).expect(400);
    expect(JSON.stringify(unread.body.error)).toContain('timeout');
    await run(form({ autonomy: 'reckless' })).expect(400);
  });

  it('diagnoses a batch of a model that fails the same way twice, before it asks — S-79', async () => {
    w.script.structuredOutput = NOTE;
    await w
      .http()
      .post('/permission-rules')
      .set(w.auth())
      .send({
        pattern: 'shell(ls nao-existe)',
        decision: 'allow',
        scope: 'project',
        projectPath: w.root,
      })
      .expect(201);
    const started = await run(
      form({ inputs: { spec: 'a.md', batches: ['fase 1'], verify: 'ls nao-existe' } }),
    ).expect(202);
    const failed = await w.settled(String(started.body.runId), 'failed');

    // The same failure twice is no progress: the batch's diagnosis runs, then the person is asked.
    const last = failed.steps.slice(-2).map((entry) => [entry.step, entry.error?.kind]);
    expect(last).toEqual([
      ['check', 'noProgress'],
      ['diagnose', 'noProgress'],
    ]);
  });

  it('fixes a verification that fails printing nothing, saying so to the session — D-96', async () => {
    w.script.structuredOutput = NOTE;
    await w
      .http()
      .post('/permission-rules')
      .set(w.auth())
      .send({ pattern: 'shell(false)', decision: 'allow', scope: 'project', projectPath: w.root })
      .expect(201);
    const started = await run(
      form({ inputs: { spec: 'a.md', batches: ['fase 1'], verify: 'false' } }),
    ).expect(202);
    const failed = await w.settled(String(started.body.runId), 'failed');

    expect(failed.steps.filter((entry) => entry.step === 'fix')).toHaveLength(3);
    expect(failed.steps.some((entry) => entry.error?.kind === 'sessionFailed')).toBe(false);
    expect(
      w.record.prompts.some((prompt) => prompt.includes('(the command printed nothing)')),
    ).toBe(true);
  });

  it('customises a model into a workflow of the user’s that runs only once activated — S-174, S-175, S-176', async () => {
    const texts = { 'workflow.template.batchesTitle': 'Em lotes' };
    const first = await w
      .http()
      .post('/workflow-templates/batches/customize')
      .set(w.auth())
      .send({ workspace: w.root, autonomy: 'balanced', budgetUsd: 5, texts })
      .expect(201);
    const second = await w
      .http()
      .post('/workflow-templates/batches/customize')
      .set(w.auth())
      .send({ workspace: w.root, autonomy: 'balanced', budgetUsd: 5, texts })
      .expect(201);

    expect([first.body.name, second.body.name]).toEqual(['Em lotes', 'Em lotes (2)']);
    expect(first.body.active ?? null).toBeNull();
    const refused = await w
      .http()
      .post(`/workflows/${String(first.body.id)}/runs`)
      .set(w.auth())
      .send({ inputs: { spec: 'a.md', batches: ['x'] } })
      .expect(409);
    expect(refused.body.error.code).toBe('WORKFLOW_NOT_ACTIVE');
  });
});
