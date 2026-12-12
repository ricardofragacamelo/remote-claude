import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { waitFor } from '../../../../support/app/wait-for';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** The label `plan-turn` recommends, and what `responder-turn` answers. */
const LITERAL = "Describe only what's true (Recommended)";

/** What `responder-low-turn` answers: the other option. */
const OTHER = 'Frame it as a starting point';

/** The note a batch session leaves, with [needsDecision] open. */
const note = (needsDecision: readonly unknown[] = []) => ({
  status: 'done',
  summary: 'lote feito',
  filesChanged: ['src/a.ts'],
  decisionsTaken: [],
  remaining: [],
  openIssues: [],
  needsDecision,
});

/** The decision a batch leaves open: the two angles of the README, the literal one recommended. */
const OPEN = {
  question: 'Which angle should the README take?',
  options: [
    { label: LITERAL, description: '' },
    { label: OTHER, description: '' },
  ],
  recommended: LITERAL,
  why: 'the project is a single file',
};

/** The role of a responder of the profile, answering as the recording [fixture] did. */
const role = (fixture: string) =>
  `"You answer for this work. [fixture:${fixture}] [structured:recorded]"`;

/**
 * The architect and the reviewer of the profiles (plan 35, F4) against the real application: the run
 * that owns a batch session answers its questions and its plans, and its architect reads the open
 * decisions of a note — over the scripted SDK and PostgreSQL.
 */
describe('the answers of a profile, in a run of batches', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp({
      RC_PERMISSION_TIMEOUT_MS: '60000',
      RC_QUESTION_TIMEOUT_MS: '30000',
    });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
  });

  /** A run of [items], one read-only batch session each, prompted with [tag]. */
  const batches = (items: string, head: string, tag = '', permissions = 'read-only') =>
    workflowText(
      'Lotes',
      `  each:\n    action: foreach\n    items: ${items}\n    as: batch\n    steps:\n      implement:\n        action: session.start\n        workspace: ${w.root}\n        prompt: "implemente {{ batch }}${tag}"\n        permissions: ${permissions}\n        output: handoff\n`,
      head,
    );

  async function requests() {
    return w.query<{
      kind: string;
      via: string | null;
      handled_by: Record<string, unknown> | null;
    }>(
      sql`SELECT tool_kind AS kind, via, handled_by FROM permission_requests ORDER BY requested_at`,
    );
  }

  it('answers the question and the plan of its own batch session, by its architect and its reviewer — S-92', async () => {
    const runId = await w.start(
      batches(
        '["fase 1"]',
        `responders:\n  architect: { prompt: ${role('responder-turn')} }\n  reviewer: { prompt: ${role('reviewer-approve-turn')} }`,
        ' [fixture:plan-turn]',
        'rules-then-human',
      ),
    );

    // The plan approved, the first change of the batch is the person's: no profile answers a tool.
    const rows = await waitFor('a tool for the person', requests, (found) =>
      found.some((row) => row.kind !== 'question' && row.kind !== 'plan'),
    );
    expect(
      rows.map((row) => [row.kind, row.via, row.handled_by?.['runId'], row.handled_by?.['step']]),
    ).toEqual([
      ['question', 'workflow', runId, 'architect'],
      ['plan', 'workflow', runId, 'reviewer'],
      [expect.any(String), null, undefined, undefined],
    ]);
    // Taken by the run that owns the session, not by a trigger: no other run was made.
    expect(await w.query(sql`SELECT id FROM workflow_runs`)).toHaveLength(1);
    await w.http().post(`/workflow-runs/${runId}/abort`).set(w.auth()).send({}).expect(202);
    await w.settled(runId, 'stopped');
  });

  it('takes the open decision of a note its architect agrees with, in `autonomous` — S-96', async () => {
    w.script.structuredOutput = note([OPEN]);
    const runId = await w.start(
      batches(
        '["fase 1"]',
        `autonomy: autonomous\nresponders:\n  architect: { prompt: ${role('responder-turn')} }`,
      ),
    );

    const run = await w.settled(runId, 'succeeded');

    const handoff = run.items[0]?.handoff;
    expect(handoff?.needsDecision).toEqual([]);
    expect(handoff?.decisionsTaken).toEqual([
      expect.stringContaining(`${LITERAL} (confirmed by the architect`),
    ]);
    expect(await w.query(sql`SELECT id FROM decisions`)).toEqual([]);
  });

  it('leaves to the person the decision its architect chose otherwise, both advices side by side — S-97', async () => {
    w.script.structuredOutput = note([OPEN]);
    const runId = await w.start(
      batches(
        '["fase 1"]',
        `autonomy: autonomous\nresponders:\n  architect: { prompt: ${role('responder-low-turn')} }`,
      ),
    );

    const [decision] = await waitFor(
      'the decision for the person',
      () => w.query<{ questions: unknown }>(sql`SELECT questions FROM decisions`),
      (rows) => rows.length > 0,
    );
    const told = JSON.stringify(decision?.questions);
    expect(told).toContain(`The architect chose ${OTHER}`);
    expect(told).toContain(OPEN.why);
    // The run waits for the person: in `autonomous`, a decision the architect did not settle holds it.
    expect((await w.read(runId)).status).toBe('waiting');
  });

  it('leaves the open decision to the person in `balanced`, and the batch that does not wait for it goes on — S-98', async () => {
    w.script.structuredOutput = note([OPEN]);
    const runId = await w.start(
      batches('[{ label: "fase 1" }, { label: "fase 2", dependsOn: [] }]', ''),
    );

    // Both batches asked the person, the second while the first waited: nobody answered for them.
    const run = await w.until(
      runId,
      (found) => found.items.length === 2 && found.items.every((item) => item.status === 'blocked'),
      'both batches waiting for the person',
    );

    expect(run.status).toBe('waiting');
    expect(await w.query(sql`SELECT id FROM decisions`)).toHaveLength(2);
    // No architect read the notes: the two sessions are the batches'.
    expect(run.sessions).toBe(2);
  });
});
