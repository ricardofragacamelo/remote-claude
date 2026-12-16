import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';

import { runErrorOf } from '@domain/workflow';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** A note every batch session of the scripted SDK answers with. */
const NOTE = {
  status: 'done',
  summary: 'lote feito',
  filesChanged: ['src/a.ts'],
  decisionsTaken: [],
  remaining: [],
  openIssues: [],
  needsDecision: [],
};

/**
 * The chained work against the real application (plan 34, F1): the routes, the engine, the session
 * module over the scripted SDK, the box of decisions and the centre — PostgreSQL underneath.
 */
describe('the chained work of a run', () => {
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

  const batchSession = (name: string) =>
    `      ${name}:\n        action: session.start\n        workspace: ${w.root}\n        prompt: "implemente {{ batch }}"\n        permissions: rules-then-human\n        output: handoff\n`;
  const foreach = (items: string, head = '') =>
    workflowText(
      'Lotes',
      `  each:\n    action: foreach\n    items: ${items}\n    as: batch\n    steps:\n${batchSession('implement')}`,
      head,
    );

  it('runs four batches, one session each, and keeps each note — S-21, S-08', async () => {
    w.script.structuredOutput = NOTE;
    const runId = await w.start(foreach('["fase 1", "fase 2", "fase 3", "fase 4"]'));
    const run = await w.settled(runId, 'succeeded');

    expect(run.items.map((item) => [item.label, item.status, item.handoff?.summary])).toEqual([
      ['fase 1', 'done', 'lote feito'],
      ['fase 2', 'done', 'lote feito'],
      ['fase 3', 'done', 'lote feito'],
      ['fase 4', 'done', 'lote feito'],
    ]);
    expect(run.sessions).toBe(4);
    const origins = await w.query<{ item_index: number }>(
      sql`SELECT item_index FROM session_origins WHERE workflow_run_id = ${runId} ORDER BY item_index`,
    );
    expect(origins.map((row) => row.item_index)).toEqual([0, 1, 2, 3]);
    expect(w.record.prompts.filter((prompt) => prompt.startsWith('implemente'))).toEqual([
      'implemente fase 1',
      'implemente fase 2',
      'implemente fase 3',
      'implemente fase 4',
    ]);

    const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);
    expect(record.body.items).toHaveLength(4);
    expect(record.body.items[0]).toMatchObject({ labelOrigin: 'user', handoff: NOTE });
  });

  it('fails the batch with invalidOutput, keeping what the agent answered — S-11', async () => {
    w.script.structuredOutput = { status: 'talvez', summary: 'x' };
    const runId = await w.start(foreach('["fase 1"]'));
    const run = await w.settled(runId, 'failed');
    const error = runErrorOf(run.steps.find((entry) => entry.step === 'implement')?.error ?? null);

    expect(error?.kind).toBe('invalidOutput');
    expect(run.items[0]?.status).toBe('failed');
  });

  it('an empty list ends without a session — S-22', async () => {
    const runId = await w.start(foreach('[]'));
    const run = await w.settled(runId, 'succeeded');

    expect(run.sessions).toBe(0);
    expect(run.items).toEqual([]);
  });

  it('refuses 51 batches when the run is asked for, and takes 50 — S-23', async () => {
    const text = foreach(
      '"{{ inputs.batches }}"',
      'inputs:\n  batches: { type: list, label: Lotes }',
    );
    const { id } = await w.activate(text);
    const of = (count: number) => Array.from({ length: count }, (_, index) => `l${String(index)}`);

    const refused = await w
      .http()
      .post(`/workflows/${id}/runs`)
      .set(w.auth())
      .send({ inputs: { batches: of(51) } });
    expect(refused.status).toBe(400);
    expect(JSON.stringify(refused.body)).toContain('maxItems');

    await w
      .http()
      .post(`/workflows/${id}/runs`)
      .set(w.auth())
      .send({ inputs: { batches: of(50) } })
      .expect(202);
  });

  it('repeats until nothing is left: one iteration when the first note says so — S-29', async () => {
    w.script.structuredOutput = NOTE;
    const runId = await w.start(
      workflowText(
        'Ate concluir',
        `  loop:\n    action: repeat\n    until: { steps.implement.output.remaining: { isEmpty: true } }\n    steps:\n${batchSession('implement').replace('{{ batch }}', 'o próximo')}`,
      ),
    );
    const run = await w.settled(runId, 'succeeded');

    expect(run.items).toHaveLength(1);
    expect(run.items[0]).toMatchObject({ label: null, labelOrigin: 'agent', status: 'done' });
  });

  it('repeats until the recorded notes leave nothing — a sequence shared by prompts that differ, plan 34 B-37, S-212', async () => {
    const prompt =
      '[fixtures*:handoff-turn,handoff-partial-turn,handoff-done-turn] do the next part; done: {{ run.handoffs | summaries | bullets }}';
    // `rules-only`: the recorded Write is refused by no rule, and the note still comes back — what
    // this proves is the order of the notes, not the file.
    const implement =
      `      implement:\n        action: session.start\n        workspace: ${w.root}\n        prompt: ${JSON.stringify(prompt)}\n` +
      `        permissions: rules-only\n        output: handoff\n`;
    const runId = await w.start(
      workflowText(
        'Ate esvaziar',
        `  loop:\n    action: repeat\n    maxIterations: 5\n    until: { steps.implement.output.remaining: { isEmpty: true } }\n    steps:\n${implement}`,
      ),
    );
    const run = await w.settled(runId, 'succeeded');

    expect(run.items.map((item) => item.handoff?.remaining)).toEqual([
      ['routes', 'screens'],
      ['screens'],
      [],
    ]);
  });

  const PLANNER = (extra = '') =>
    workflowText(
      'Planejador',
      `  plan:\n    action: session.start\n    workspace: ${w.root}\n    prompt: "planeje"\n    permissions: rules-then-human\n    output:\n      schema:\n        batches: { type: list, of: text }\n` +
        '  approve:\n    action: decision.request\n    title: Aprovar os lotes\n    questions:\n      - id: batches\n        prompt: Estes lotes?\n        kind: list\n        items: "{{ steps.plan.output.batches }}"\n' +
        '  each:\n    action: foreach\n    items: "{{ steps.approve.output.lists.batches }}"\n    as: batch\n    steps:\n      work: { action: notify, message: "{{ batch }}" }',
      extra,
    );

  async function proposed(runId: string): Promise<string> {
    const run = await w.until(runId, (r) => r.wait?.kind === 'decision', 'the list decision');
    return String(run.wait?.reference);
  }

  it('opens the list as a decision, and runs it as a person edited it — S-33, S-34', async () => {
    w.script.structuredOutput = { batches: ['um', 'dois', 'três', 'quatro'] };
    const runId = await w.start(PLANNER());
    const decisionId = await proposed(runId);

    const opened = await w.http().get(`/decisions/${decisionId}`).set(w.auth()).expect(200);
    expect(opened.body.questions[0]).toMatchObject({
      kind: 'list',
      items: ['um', 'dois', 'três', 'quatro'],
      itemsMax: 50,
    });

    await w
      .http()
      .post(`/decisions/${decisionId}/answer`)
      .set(w.auth())
      .send({
        answers: [{ questionId: 'batches', selected: ['approve'], items: ['três', 'dois', 'um'] }],
      })
      .expect(200);
    const run = await w.settled(runId, 'succeeded');

    expect(run.items.map((item) => [item.label, item.labelOrigin])).toEqual([
      ['três', 'agent'],
      ['dois', 'agent'],
      ['um', 'agent'],
    ]);
    expect(run.steps.find((entry) => entry.step === 'plan')?.output).toMatchObject({
      structured: { batches: ['um', 'dois', 'três', 'quatro'] },
    });
  });

  it('a rejected list stops the run without a batch — S-35', async () => {
    w.script.structuredOutput = { batches: ['um'] };
    const runId = await w.start(PLANNER());
    const decisionId = await proposed(runId);

    await w
      .http()
      .post(`/decisions/${decisionId}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'batches', selected: ['reject'] }] })
      .expect(200);
    const run = await w.settled(runId, 'stopped');

    expect(run.items).toEqual([]);
  });

  it('an empty proposal waits for a person with the warning, and cannot be approved empty — S-36', async () => {
    w.script.structuredOutput = { batches: [] };
    const runId = await w.start(PLANNER());
    const decisionId = await proposed(runId);

    const opened = await w.http().get(`/decisions/${decisionId}`).set(w.auth()).expect(200);
    expect(opened.body.questions[0]).toMatchObject({ items: [], itemsNotice: 'empty' });
    const empty = await w
      .http()
      .post(`/decisions/${decisionId}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'batches', selected: ['approve'], items: [] }] });
    expect(empty.status).toBe(422);
    expect((await w.read(runId)).status).toBe('waiting');
  });

  it('tells the centre of each batch done, by the label a person wrote — S-38, S-41', async () => {
    w.script.structuredOutput = NOTE;
    const runId = await w.start(foreach('["fase 1", "fase 2"]', 'notifyOn: [itemDone]'));
    await w.settled(runId, 'succeeded');

    // The notice is told after the batch ends, not before the run settles: the last one may still be
    // on its way to the centre, so the test waits for it rather than reading once.
    await vi.waitFor(
      async () => {
        const rows = await w.query<{ message_key: string; params: Record<string, unknown> }>(
          sql`SELECT message_key, params FROM notifications WHERE message_key LIKE 'notification.workflow.item%' ORDER BY created_at`,
        );
        expect(rows.map((row) => [row.message_key, row.params['label']])).toEqual([
          ['notification.workflow.itemDone', 'fase 1'],
          ['notification.workflow.itemDone', 'fase 2'],
        ]);
      },
      { timeout: 5000, interval: 50 },
    );
  });
});
