import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const STEPS =
  '  tell: { action: notify, message: m, next: again }\n  again: { action: notify, message: n }\n';

/**
 * A run drawn on its flow against the real application — the route, the owner, the batch asked
 * (plan 36, B-22; S-113).
 */
describe('the flow of a run', () => {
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

  const graphOf = (runId: string, query = '') =>
    w.http().get(`/workflow-runs/${runId}/graph${query}`).set(w.auth());

  it('draws a run that ended on the flow of its version, every step done — S-107', async () => {
    const runId = await w.start(workflowText('Desenho', STEPS));
    await w.settled(runId, 'succeeded');

    const drawn = await graphOf(runId).expect(200);

    expect(drawn.body).toMatchObject({
      runId,
      version: 1,
      versions: [1],
      imported: false,
      item: null,
      current: null,
      errors: [],
    });
    const states = drawn.body.states as { node: string; state: string; visits: number }[];
    expect(states.find((state) => state.node === 'tell')).toMatchObject({
      state: 'done',
      visits: 1,
    });
    expect(states.find((state) => state.node === 'again')).toMatchObject({
      state: 'done',
      visits: 1,
    });
    expect((drawn.body.edges as { edge: string }[]).map((edge) => edge.edge)).toEqual(
      expect.arrayContaining(['$trigger>tell:next', 'tell>again:next']),
    );
    expect(drawn.body.graph.nodes.length).toBeGreaterThanOrEqual(4);
  });

  it('answers 404 for a run of somebody else, as for one that does not exist — S-113', async () => {
    const runId = await w.start(workflowText('Alheio', STEPS));
    await w.settled(runId, 'succeeded');
    await w.query(sql`UPDATE workflow_runs SET user_id = 'auth|someone-else' WHERE id = ${runId}`);

    const theirs = await graphOf(runId).expect(404);
    const none = await graphOf('01JDS0000000000000000NONE').expect(404);

    expect(theirs.body).toMatchObject({ error: { code: 'WORKFLOW_RUN_NOT_FOUND' } });
    expect(none.body).toMatchObject({ error: { code: 'WORKFLOW_RUN_NOT_FOUND' } });
  });

  it('refuses a batch that is not a number with 400', async () => {
    const runId = await w.start(workflowText('Lote', STEPS));
    await w.settled(runId, 'succeeded');

    await graphOf(runId, '?item=first').expect(400);
    await graphOf('not-a-run-id').expect(400);
    await graphOf(runId, '?item=0').expect(200);
  });

  it('refuses a caller with no token with 401', async () => {
    await w.http().get('/workflow-runs/any/graph').expect(401);
  });
});
