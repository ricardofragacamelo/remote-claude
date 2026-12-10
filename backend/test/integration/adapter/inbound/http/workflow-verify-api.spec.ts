import { gunzipSync } from 'node:zlib';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { runErrorOf } from '@domain/workflow';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/**
 * The verification of the chained work against the real application (plan 34, F2): a real shell, the
 * rules of plan 15, the box of decisions over HTTP, the logs and the trail in PostgreSQL.
 */
describe('the verification of a run', () => {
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

  const verifying = (command: string, extra = '') =>
    workflowText(
      'Verificar',
      `  check:\n    action: verify\n    command: "${command}"\n    workspace: ${w.root}\n${extra}`,
    );

  const rule = (command: string, decision: 'allow' | 'deny') =>
    w
      .http()
      .post('/permission-rules')
      .set(w.auth())
      .send({ pattern: `shell(${command})`, decision, scope: 'project', projectPath: w.root })
      .expect(201);

  const rulesFor = async (command: string) =>
    (await w.http().get('/permission-rules').set(w.auth()).expect(200)).body.rules.filter(
      (found: { pattern: string }) => found.pattern === `shell(${command})`,
    ) as { id: string; status: string; expiresAt: string | null }[];

  async function asked(runId: string): Promise<string> {
    const run = await w.until(runId, (r) => r.wait?.kind === 'decision', 'the authorisation');
    return String(run.wait?.reference);
  }

  const answer = (decisionId: string, choice: string) =>
    w
      .http()
      .post(`/decisions/${decisionId}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'authorize', selected: [choice] }] })
      .expect(200);

  it('runs what a rule lets run, keeps the log and says it in the trail — S-49, S-60, S-66', async () => {
    await rule('echo verificado', 'allow');
    const runId = await w.start(verifying('echo verificado'));
    const run = await w.settled(runId, 'succeeded');

    expect(run.steps[0]?.output).toMatchObject({ passed: true, exitCode: 0, log: 'check-run-1' });
    const [log] = await w.query<{ content: Buffer; truncated: boolean }>(
      sql`SELECT content, truncated FROM workflow_run_logs WHERE run_id = ${runId} AND name = 'check-run-1'`,
    );
    expect(gunzipSync(log?.content as Buffer).toString()).toBe('verificado\n');
    expect(log?.truncated).toBe(false);
    const trail = await w.query<{ kind: string; details: Record<string, unknown> }>(
      sql`SELECT kind, details FROM audit_events WHERE kind = 'workflow.verified'`,
    );
    expect(trail).toEqual([
      expect.objectContaining({
        details: expect.objectContaining({
          command: 'echo verificado',
          folder: w.root,
          exitCode: 0,
        }),
      }),
    ]);
  });

  it('with no rule asks, and "during the run" grants a rule taken back at the end — S-50, S-51', async () => {
    const runId = await w.start(verifying('echo durante'));
    const decisionId = await asked(runId);
    const decision = await w.http().get(`/decisions/${decisionId}`).set(w.auth()).expect(200);
    expect(decision.body).toMatchObject({
      titleKey: 'workflow.decision.authorizeTitle',
      titleParams: { command: 'echo durante' },
    });

    await answer(decisionId, 'duringRun');
    await w.settled(runId, 'succeeded');

    const stored = () =>
      w.query<{ expires_at: string; revoked_at: string | null }>(
        sql`SELECT expires_at, revoked_at FROM permission_rules WHERE pattern = 'shell(echo durante)'`,
      );
    expect(await stored()).toHaveLength(1);
    expect((await stored())[0]?.expires_at).toBeTruthy();
    await expect
      .poll(async () => (await stored())[0]?.revoked_at ?? null, { timeout: 10_000 })
      .not.toBeNull();
  });

  it('"always" keeps the rule; "no" fails the batch with permissionDenied — S-52', async () => {
    const always = await w.start(verifying('echo sempre'));
    await answer(await asked(always), 'always');
    await w.settled(always, 'succeeded');
    expect((await rulesFor('echo sempre'))[0]?.status).toBe('active');

    const refused = await w.start(verifying('echo nunca'));
    await answer(await asked(refused), 'no');
    const run = await w.settled(refused, 'failed');
    expect(runErrorOf(run.steps[0]?.error ?? null)?.kind).toBe('permissionDenied');
  });

  it('a deny fails the step without asking — S-54', async () => {
    await rule('echo negado', 'deny');
    const runId = await w.start(verifying('echo negado'));
    const run = await w.settled(runId, 'failed');

    expect(runErrorOf(run.steps[0]?.error ?? null)?.kind).toBe('permissionDenied');
    const decisions = await w.query(sql`SELECT id FROM decisions`);
    expect(decisions).toEqual([]);
  });

  it('a rule taken back between two runs asks again — S-56', async () => {
    await rule('echo revogado', 'allow');
    const first = await w.start(verifying('echo revogado'));
    await w.settled(first, 'succeeded');
    const [granted] = await rulesFor('echo revogado');
    await w
      .http()
      .delete(`/permission-rules/${String(granted?.id)}`)
      .set(w.auth())
      .expect((reply) => {
        expect([200, 204]).toContain(reply.status);
      });

    const second = await w.start(verifying('echo revogado'));
    expect(await asked(second)).toEqual(expect.any(String));
  });

  it('fails a batch on an exit code that is not 0, keeping the summary — S-57, S-47', async () => {
    await rule('surely-not-a-command-34', 'allow');
    const runId = await w.start(verifying('surely-not-a-command-34'));
    const run = await w.settled(runId, 'failed');

    expect(runErrorOf(run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'verificationFailed',
      params: { exitCode: '127' },
    });
    expect(String(run.steps[0]?.output?.['summary'])).toContain('not found');
  });

  it('aborting the run in the middle of the command kills it, and cancels the step — S-45', async () => {
    await rule('sleep 30', 'allow');
    const runId = await w.start(verifying('sleep 30'));
    await w.until(runId, (r) => r.wait?.kind === 'command', 'the command running');

    await w.http().post(`/workflow-runs/${runId}/abort`).set(w.auth()).send({}).expect(202);
    const run = await w.settled(runId, 'stopped');

    expect(run.steps[0]?.status).toBe('cancelled');
  });
});
