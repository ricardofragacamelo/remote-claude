import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { SessionRegistry } from '@application/session';
import { SessionId } from '@domain/session';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/**
 * The long wait against the real application (plan 34, F5): the permission module, the session
 * module over the scripted SDK, the box of decisions — a `holdFor` of one second.
 */
describe('the long wait of a run', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp({ RC_WORKFLOW_HOLD_FOR_MS: '1000' });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
  });

  const session = (fixture: string) =>
    `  work:\n    action: session.start\n    workspace: ${w.root}\n    prompt: "[fixture:${fixture}] trabalhe"\n    permissions: rules-then-human\n`;

  const requests = () =>
    w.query<{ status: string; expires_at: string; requested_at: string }>(
      sql`SELECT status, expires_at, requested_at FROM permission_requests`,
    );

  async function parked(fixture: string): Promise<string> {
    const runId = await w.start(workflowText('Espera', session(fixture)));
    await w.until(runId, (run) => run.wait?.kind === 'decision', 'the session parks');
    return runId;
  }

  it('asks with no person’s deadline, parks after holdFor, and asks again as a decision — S-139, S-140, S-145', async () => {
    const runId = await parked('outcome-turn');
    const run = await w.read(runId);
    const [request] = await requests();

    // The run's request waited the run's ceiling, not RC_PERMISSION_TIMEOUT_MS.
    const waited =
      new Date(String(request?.expires_at)).getTime() -
      new Date(String(request?.requested_at)).getTime();
    expect(waited).toBeGreaterThan(24 * 3_600_000);
    const parkedSession = run.steps[0]?.output?.['parked'] as { session: { id: string } };
    expect(
      w.harness.app.get(SessionRegistry).find(SessionId.create(parkedSession.session.id)),
    ).toBeNull();
    const decisions = await w.query<{ title_key: string; status: string }>(
      sql`SELECT title_key, status FROM decisions`,
    );
    expect(decisions).toEqual([{ title_key: 'workflow.decision.parkedTitle', status: 'open' }]);
  });

  it('the answer reopens the conversation, or fails the step when it is gone — S-147, S-159', async () => {
    const runId = await parked('plan-turn');
    const box = await w.http().get('/decisions').set(w.auth()).expect(200);
    const decision = box.body.items.find(
      (item: { titleKey?: string }) => item.titleKey === 'workflow.decision.parkedTitle',
    );
    await w
      .http()
      .post(`/decisions/${String(decision.id)}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'q1', selected: ['o1'] }] })
      .expect(200);
    const after = await w.until(
      runId,
      (run) => run.wait?.kind !== 'decision',
      'the answer wakes it',
    );

    // The scripted SDK keeps no conversation to reopen: the step says so, for the batch again.
    const failed = after.steps[0]?.error as { params?: { cause?: string } } | null;
    const reopened = after.wait?.kind === 'turn';
    expect(reopened || failed?.params?.cause === 'conversationGone').toBe(true);
  });

  it('stopping a run whose session parked discards the wait — S-161', async () => {
    const runId = await parked('outcome-turn');
    await w.http().post(`/workflow-runs/${runId}/stop`).set(w.auth()).expect(202);
    const run = await w.settled(runId, 'stopped');

    expect(run.wait).toBeNull();
    expect(run.steps[0]?.status).toBe('cancelled');
  });
});
