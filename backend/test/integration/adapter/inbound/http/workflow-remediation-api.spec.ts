import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { runErrorOf } from '@domain/workflow';
import { waitFor } from '../../../../support/app/wait-for';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** The note every session of the scripted SDK answers with. */
const NOTE = {
  status: 'done',
  summary: 'lote feito',
  filesChanged: [],
  decisionsTaken: [],
  remaining: [],
  openIssues: [],
  needsDecision: [],
};

/** A command that always fails the same way: printed, then exit 1. */
const FAILING = 'echo falhou; exit 1';

/**
 * The errors and remediations of the chained work against the real application (plan 34, F3): the
 * fixes, no progress, the decision of an escalation answered in the box, the controls of a batch, the
 * guidance for the next batch — PostgreSQL underneath, a real shell for the verification.
 */
describe('the errors and remediations of the chained work', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
    w.script.structuredOutput = NOTE;
  });

  const allow = (command: string) =>
    w
      .http()
      .post('/permission-rules')
      .set(w.auth())
      .send({
        pattern: `shell(${command})`,
        decision: 'allow',
        scope: 'project',
        projectPath: w.root,
      })
      .expect(201);

  const session = (name: string, prompt: string, extra = '') =>
    `      ${name}:\n        action: session.start\n        workspace: ${w.root}\n        prompt: "${prompt}"\n        permissions: rules-then-human\n        output: handoff\n${extra}`;

  /** One batch: implement, verify, fix while it can — escalated when it cannot. */
  const fixing = (command: string) =>
    workflowText(
      'Corrigir',
      `  each:\n    action: foreach\n    items: [a]\n    as: batch\n    onItemFailure: escalate\n    steps:\n` +
        session('implement', 'implemente {{ batch }}') +
        `      check:\n        action: verify\n        command: "${command}"\n        workspace: ${w.root}\n        maxVisits: 3\n        onError: { goto: fix }\n        next: end\n` +
        session(
          'fix',
          'corrija: {{ steps.check.output.summary }} {{ remediation.guidance | default(\\"\\") }}',
          '        maxVisits: 2\n        next: check\n',
        ),
    );

  type Escalation = { id: string; questions: { options: { id: string }[] }[] } | undefined;

  // The run fails, then the box opens its decision: on a loaded machine the second comes a moment
  // after the first, so the box is read until it has it (plan 34, progress, cycles 22 and 23).
  const escalation = (): Promise<Escalation> =>
    waitFor(
      'the escalated decision in the box',
      async () => {
        const box = await w.http().get('/decisions').set(w.auth()).expect(200);
        return box.body.items.find(
          (item: { titleKey?: string }) => item.titleKey === 'workflow.decision.escalatedTitle',
        ) as Escalation;
      },
      (found) => found !== undefined,
    );

  it('the same failure twice is no progress, escalated to the box; its answer skips the batch — S-70, S-101, S-103', async () => {
    await allow(FAILING);
    const runId = await w.start(fixing(FAILING));
    const run = await w.settled(runId, 'failed');
    const error = runErrorOf(run.steps.at(-1)?.error ?? null);
    expect(error).toMatchObject({
      kind: 'noProgress',
      open: true,
      params: { cause: 'sameFailure' },
    });
    expect(w.record.prompts.find((prompt) => prompt.startsWith('corrija'))).toContain('falhou');

    const decision = await escalation();
    expect(decision?.questions[0]?.options.map((option) => option.id)).toContain('skipItem');
    // The record of the run carries the key of its title, for the panel to translate (D-41) — once
    // the run has linked the decision, which it does after the box opened it.
    await w.until(runId, (linked) => linked.decisions.length > 0, 'the decision linked to the run');
    const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);
    expect(record.body.decisions.at(-1)).toMatchObject({
      titleKey: 'workflow.decision.escalatedTitle',
      titleParams: { step: expect.any(String) },
    });
    await w
      .http()
      .post(`/decisions/${String(decision?.id)}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'remediation', selected: ['skipItem'] }] })
      .expect(200);
    const after = await w.settled(runId, 'succeeded');

    expect(after.items[0]?.status).toBe('skipped');
    expect(after.remediations.at(-1)).toMatchObject({ action: 'skipItem', from: 'web' });
  });

  it('a remediation from the panel withdraws the decision of the escalation — S-102', async () => {
    await allow(FAILING);
    const runId = await w.start(fixing(FAILING));
    const run = await w.settled(runId, 'failed');
    const decision = await escalation();
    await w
      .http()
      .post(`/workflow-runs/${runId}/remediations`)
      .set(w.auth())
      .send({ error: run.steps.at(-1)?.seq, action: 'stop' })
      .expect(202);

    await expect
      .poll(async () => {
        const [row] = await w.query<{ status: string }>(
          sql`SELECT status FROM decisions WHERE id = ${String(decision?.id)}`,
        );
        return row?.status;
      })
      .not.toBe('open');
  });

  it('retryWithGuidance sends the text to one more fix — S-82', async () => {
    await allow(FAILING);
    const runId = await w.start(fixing(FAILING));
    const run = await w.settled(runId, 'failed');
    await w
      .http()
      .post(`/workflow-runs/${runId}/remediations`)
      .set(w.auth())
      .send({ error: run.steps.at(-1)?.seq, action: 'retryWithGuidance', text: 'olhe o relógio' })
      .expect(202);

    await expect
      .poll(() => w.record.prompts.some((prompt) => prompt.includes('olhe o relógio')))
      .toBe(true);
  });

  it('editAndResume goes on in a newer version of the workflow — S-90', async () => {
    await allow(FAILING);
    await allow('echo passou');
    const text = workflowText(
      'Editar',
      `  check:\n    action: verify\n    command: "${FAILING}"\n    workspace: ${w.root}\n`,
    );
    const { id } = await w.activate(text);
    const runId = await w.runOf(id);
    const run = await w.settled(runId, 'failed');
    await w
      .http()
      .put(`/workflows/${id}`)
      .set(w.auth())
      .set('If-Match', '"1"')
      .send({ yaml: text.replace(FAILING, 'echo passou') })
      .expect(200);
    await w
      .http()
      .post(`/workflow-runs/${runId}/remediations`)
      .set(w.auth())
      .send({ error: run.steps.at(-1)?.seq, action: 'editAndResume', version: 2, step: 'check' })
      .expect(202);
    const after = await w.settled(runId, 'succeeded');

    expect(after.version).toBe(2);
    const trail = await w.query<{ details: Record<string, unknown> }>(
      sql`SELECT details FROM audit_events WHERE kind = 'workflow.remediated'`,
    );
    expect(trail[0]?.details).toMatchObject({
      action: 'editAndResume',
      fromVersion: 1,
      toVersion: 2,
    });
  });

  describe('the controls of a batch, and the guidance for the next — B-17', () => {
    const ASK =
      '      ask:\n        action: decision.request\n        title: Seguir?\n        questions:\n          - prompt: Seguimos?\n            options: [Sim, Não]\n';
    const held = () =>
      workflowText(
        'Lotes',
        `  each:\n    action: foreach\n    items: [a, b, c]\n    as: batch\n    steps:\n${ASK}` +
          session('work', 'trabalhe {{ batch }} {{ remediation.guidance | default(\\"\\") }}'),
      );
    const control = (runId: string, index: number, verb: string) =>
      w
        .http()
        .post(`/workflow-runs/${runId}/items/${String(index)}/${verb}`)
        .set(w.auth());
    const answerFirst = async () => {
      const box = await w.http().get('/decisions').set(w.auth()).expect(200);
      await w
        .http()
        .post(`/decisions/${String(box.body.items[0].id)}/answer`)
        .set(w.auth())
        .send({ answers: [{ questionId: 'q1', selected: ['o1'] }] })
        .expect(200);
    };

    it('skips a batch that has not started; 404 for none, 409 for one at work — S-94, S-98', async () => {
      const runId = await w.start(held());
      await w.until(runId, (run) => run.wait?.kind === 'decision', 'the first batch asks');

      const skipped = await control(runId, 2, 'skip').expect(202);
      expect(skipped.body.applied).toBe(true);
      expect((await control(runId, 2, 'skip').expect(202)).body.applied).toBe(false);
      const none = await control(runId, 9, 'skip').expect(404);
      expect(none.body.error.code).toBe('WORKFLOW_ITEM_NOT_FOUND');
      const working = await control(runId, 0, 'skip').expect(409);
      expect(working.body.error.code).toBe('WORKFLOW_ITEM_STATE_CONFLICT');
      await control(runId, 0, 'dance').expect(400);

      await answerFirst();
      await w.until(
        runId,
        (run) => run.wait?.kind === 'decision' && run.items[1]?.status === 'running',
        'the second batch asks',
      );
      await answerFirst();
      const run = await w.settled(runId, 'succeeded');
      expect(run.items.map((item) => item.status)).toEqual(['done', 'done', 'skipped']);
      const trail = await w.query<{ details: Record<string, unknown> }>(
        sql`SELECT details FROM audit_events WHERE kind = 'workflow.controlled'`,
      );
      expect(trail).toEqual([
        expect.objectContaining({
          details: expect.objectContaining({ control: 'item.skip', item: 2 }),
        }),
      ]);
    });

    it('guidance for the next batch is kept, then goes into its prompt once — S-97', async () => {
      const runId = await w.start(held());
      await w.until(runId, (run) => run.wait?.kind === 'decision', 'the first batch asks');
      await w
        .http()
        .post(`/workflow-runs/${runId}/guidance`)
        .set(w.auth())
        .send({ text: 'cuidado com o cache', target: 'nextItem' })
        .expect(202);
      const [kept] = await w.query<{ next_guidance: string | null }>(
        sql`SELECT next_guidance FROM workflow_runs WHERE id = ${runId}`,
      );
      expect(kept?.next_guidance).toBe('cuidado com o cache');

      await answerFirst();
      await w.until(
        runId,
        (run) => run.items[1]?.status === 'running' && run.wait?.kind === 'decision',
        'the second batch asks',
      );
      await answerFirst();
      await w.until(
        runId,
        (run) => run.items[2]?.status === 'running' && run.wait?.kind === 'decision',
        'the third batch asks',
      );
      await answerFirst();
      await w.settled(runId, 'succeeded');

      const work = w.record.prompts.filter((prompt) => prompt.startsWith('trabalhe')).slice(-3);
      expect(work.map((prompt) => prompt.includes('cuidado com o cache'))).toEqual([
        false,
        true,
        false,
      ]);
      const [after] = await w.query<{ next_guidance: string | null }>(
        sql`SELECT next_guidance FROM workflow_runs WHERE id = ${runId}`,
      );
      expect(after?.next_guidance).toBeNull();
    });
  });
});
