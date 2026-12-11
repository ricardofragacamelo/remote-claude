import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const NOTE = {
  status: 'done',
  summary: 'lote feito',
  filesChanged: ['notas.txt'],
  decisionsTaken: [],
  remaining: [],
  openIssues: [],
  needsDecision: [],
};

/**
 * Git and the preflight against the real application (plan 34, F4): a repository in the allowed root,
 * `git` itself, the rules of plan 15, the box of decisions and PostgreSQL.
 */
describe('git and the preflight of a run of work', () => {
  let w: WorkflowApp;
  let repo: string;

  const sh = (...args: string[]) =>
    execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
    w.script.structuredOutput = NOTE;
    repo = path.join(w.root, 'app');
    rmSync(repo, { recursive: true, force: true });
    mkdirSync(repo, { recursive: true });
    sh('init', '-q', '-b', 'main');
    sh('config', 'user.name', 'Pessoa');
    sh('config', 'user.email', 'pessoa@example.test');
    sh('commit', '-q', '--allow-empty', '-m', 'início');
  });

  // The verification writes a file — what a batch's session would have changed.
  const WRITE = 'echo lote >> notas.txt';
  const allow = (command: string) =>
    w
      .http()
      .post('/permission-rules')
      .set(w.auth())
      .send({
        pattern: `shell(${command})`,
        decision: 'allow',
        scope: 'project',
        projectPath: repo,
      })
      .expect(201);

  const work = (items: string, extra = '', head = 'git: { commit: perItem }') =>
    workflowText(
      'Trabalho',
      `${extra}  each:\n    action: foreach\n    items: ${items}\n    as: batch\n    steps:\n      implement:\n        action: session.start\n        workspace: ${repo}\n        prompt: "implemente {{ batch }}"\n        permissions: rules-then-human\n        output: handoff\n      check: { action: verify, command: "${WRITE}", workspace: ${repo} }\n`,
      `${head}\nlimits: { concurrency: parallel, maxParallel: 3 }`,
    );

  it('commits each batch on a branch of its own, in the trail — S-112, S-120', async () => {
    await allow(WRITE);
    const runId = await w.start(work('[a, b]'));
    const run = await w.settled(runId, 'succeeded');

    expect(sh('rev-parse', '--abbrev-ref', 'HEAD')).toBe(run.git?.branch);
    expect(sh('log', '--format=%s', '-n', '2')).toBe('b\na');
    expect(sh('log', '-1', '--format=%b')).toContain(`Workflow-Run: ${runId}`);
    expect(run.items.map((item) => item.commit?.['sha'])).toEqual(
      sh('log', '--format=%H', '-n', '2').split('\n').reverse(),
    );
    const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);
    expect(record.body.items[0].commit).toMatchObject({ branch: run.git?.branch });
    const trail = await w.query<{ details: Record<string, unknown> }>(
      sql`SELECT details FROM audit_events WHERE kind = 'workflow.committed'`,
    );
    expect(trail).toHaveLength(2);
  });

  it('serves the log of a verification, the diff of a batch and of the branch — plan 34, B-31, B-32', async () => {
    await allow(WRITE);
    const runId = await w.start(work('[a, b]'));
    const run = await w.settled(runId, 'succeeded');
    const get = (route: string) => w.http().get(`/workflow-runs/${runId}${route}`).set(w.auth());
    const record = await get('').expect(200);
    const log = String(record.body.items[0].verification.log);

    const read = await get(`/logs/${log}`).expect(200);
    expect(read.body).toMatchObject({ name: log, truncated: false });
    expect(typeof read.body.text).toBe('string');
    expect(read.body.size).toBe(Buffer.byteLength(read.body.text as string));
    const missing = await get('/logs/nope').expect(404);
    expect(missing.body.error).toMatchObject({
      code: 'WORKFLOW_EVIDENCE_NOT_FOUND',
      params: { reason: 'noLog' },
    });
    await get('/logs/..%2Fetc').expect(400);

    const one = await get('/diff?item=1').expect(200);
    expect(one.body).toMatchObject({ from: run.items[1]?.commit?.['sha'], to: null });
    expect(one.body.text).toContain('notas.txt');
    const whole = await get('/diff').expect(200);
    expect(whole.body).toMatchObject({ to: run.git?.branch, truncated: false });
    expect(whole.body.text).toContain('+lote');
    const none = await get('/diff?item=9').expect(404);
    expect(none.body.error.params).toEqual({ reason: 'noCommit' });
    await get('/diff?item=x').expect(400);
    await w.http().get(`/workflow-runs/nope/diff`).set(w.auth()).expect(404);

    // A run that writes no git has no diff to show.
    const plain = await w.start(work('[a]', '', ''));
    await w.settled(plain, 'succeeded');
    const outside = await w.http().get(`/workflow-runs/${plain}/diff`).set(w.auth()).expect(404);
    expect(outside.body.error.params).toEqual({ reason: 'noGit' });
  });

  it('refuses a second run in the folder with 409, naming the first — S-117', async () => {
    const extra = `  ask:\n    action: decision.request\n    title: Esperar\n    questions:\n      - prompt: Seguimos?\n        options: [Sim, Não]\n`;
    const text = workflowText(
      'Ocupa',
      `${extra}  work:\n    action: session.start\n    workspace: ${repo}\n    prompt: faça\n    permissions: rules-then-human\n`,
      'git: { commit: never }\nlimits: { concurrency: parallel, maxParallel: 3 }',
    );
    const { id } = await w.activate(text);
    const first = await w.runOf(id);
    await w.until(first, (run) => run.wait?.kind === 'decision', 'the first waits');
    const refused = await w.http().post(`/workflows/${id}/runs`).set(w.auth()).send({ inputs: {} });

    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({
      code: 'WORKFLOW_WORKSPACE_BUSY',
      params: { runId: first, folder: repo },
    });
  });

  it('repeats a batch with its commit reverted — S-116', async () => {
    await allow(WRITE);
    const ask = `      ask:\n        action: decision.request\n        title: Esperar\n        questions:\n          - prompt: Seguimos?\n            options: [Sim, Não]\n`;
    const text = `${work('[a, b]').trimEnd()}\n${ask}`;
    const runId = await w.start(text);
    await w.until(runId, (run) => run.wait?.kind === 'decision', 'the first batch asks');
    const box = await w.http().get('/decisions').set(w.auth()).expect(200);
    await w.http().post(`/workflow-runs/${runId}/pause`).set(w.auth()).expect(202);
    await w
      .http()
      .post(`/decisions/${String(box.body.items[0].id)}/answer`)
      .set(w.auth())
      .send({ answers: [{ questionId: 'q1', selected: ['o1'] }] })
      .expect(200);
    const paused = await w.until(runId, (run) => run.status === 'paused', 'paused');
    const sha = paused.items[0]?.commit?.['sha'];
    expect(sha).toBeTruthy();

    await w
      .http()
      .post(`/workflow-runs/${runId}/items/0/retry`)
      .set(w.auth())
      .send({ revertCommit: true })
      .expect(202);
    const after = await w.read(runId);

    expect(after.items[0]).toMatchObject({ status: 'pending', commit: { sha, reverted: true } });
    expect(sh('log', '-1', '--format=%s')).toMatch(/^Revert/);
    await w
      .http()
      .post(`/workflow-runs/${runId}/items/0/retry`)
      .set(w.auth())
      .send({ nope: true })
      .expect(400);
  });

  it('asks the preflight in one decision and stops on cancel, before any branch — S-127, S-130', async () => {
    execFileSync('sh', ['-c', 'echo sujo > sujo.txt'], { cwd: repo });
    const runId = await w.start(
      work(
        '[a]',
        '  preflight: { action: preflight, checks: [rulesForCommands, workspaceClean] }\n',
      ),
    );
    await w.until(runId, (run) => run.wait?.kind === 'decision', 'the preflight asks');
    const decision = (await w.http().get('/decisions').set(w.auth()).expect(200)).body.items[0];
    expect(decision).toMatchObject({ titleKey: 'workflow.decision.preflightTitle' });
    expect(decision.questions.map((question: { id: string }) => question.id)).toEqual([
      'rule:0',
      'workspace',
    ]);

    await w
      .http()
      .post(`/decisions/${String(decision.id)}/answer`)
      .set(w.auth())
      .send({
        answers: [
          { questionId: 'rule:0', selected: ['duringRun'] },
          { questionId: 'workspace', selected: ['cancel'] },
        ],
      })
      .expect(200);
    await w.settled(runId, 'stopped');

    expect(sh('branch', '--format=%(refname:short)')).toBe('main');
  });
});
