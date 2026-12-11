import { describe, expect, it, vi } from 'vitest';

import { VerificationRelease, WorkflowBootRecovery } from '@application/workflow';
import {
  runErrorOf,
  WorkflowItemStateConflictError,
  WorkflowWorkspaceBusyError,
} from '@domain/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { steps } from '../../../support/workflow/actions-harness';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import { NOTE, session, WORKSPACE } from '../../../support/workflow/chained-flows';
import { settle } from '../../../support/workflow/engine-harness';

type Harness = ReturnType<typeof chainedHarness>;

/** Runs of one workflow side by side: what the folder, not the concurrency, refuses (S-117). */
const PARALLEL = 'limits: { concurrency: parallel, maxParallel: 5 }';

/** A session at the top of the flow. */
const TOP = (prompt: string) =>
  `  implement:\n    action: session.start\n    workspace: ${WORKSPACE}\n    prompt: "${prompt}"\n    permissions: rules-then-human\n`;

/** Batches that implement and verify, with [git] and a preflight of [checks] before them. */
const WORK = (git: string, checks: string | null = null, items = '[a, b]', head = '') =>
  steps(
    (checks === null ? '' : `  preflight: { action: preflight, checks: ${checks} }\n`) +
      `  each:\n    action: foreach\n    items: ${items}\n    as: batch\n    steps:\n` +
      session('implement', 'implemente {{ batch }}') +
      `      check: { action: verify, command: npm test, workspace: ${WORKSPACE} }\n`,
    `git: ${git}\n${head}`,
  );

/** Each session of the run answers with the note, until the run waits for nothing more of them. */
async function answer(h: Harness, runId: string): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) {
    const run = await h.read(runId);
    if (run.wait?.kind !== 'turn') {
      return;
    }
    await h.turn(runId, String(run.wait.reference), { structured: NOTE });
  }
}

/** The decision the run waits for, answered with [choices] by question. */
async function decide(h: Harness, runId: string, choices: Readonly<Record<string, string>>) {
  const run = await h.read(runId);
  await h.executor.wake(runId, {
    kind: 'decision',
    reference: String(run.wait?.reference),
    data: {
      status: 'answered',
      answers: Object.entries(choices).map(([questionId, selected]) => ({
        questionId,
        selected: [selected],
      })),
    },
  });
  await settle();
}

const questionsOf = (h: Harness) =>
  (h.desk.opened.at(-1)?.questions ?? []).map((question) => question['id'] as string);

describe('git of a run of work — plan 34, B-20', () => {
  it('commits each batch that passed, its label in the message, on a branch of its own — S-112, S-120', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('{ commit: perItem }'));
    await answer(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.git).toMatchObject({ repository: true, worktree: false, origin: WORKSPACE });
    expect(run.git?.branch).toMatch(/^workflow\/acoes-/);
    expect(h.git.commits.map((commit) => commit.message.split('\n')[0])).toEqual(['a', 'b']);
    expect(h.git.commits[0]?.message).toContain(`Workflow-Run: ${runId}`);
    expect(run.items.map((item) => item.commit?.['sha'])).toEqual(['c0000001', 'c0000002']);
    expect(h.trail.filter((entry) => entry.kind === 'workflow.committed')).toHaveLength(2);
  });

  it('commits once at the end with atEnd, and never with never — S-113', async () => {
    const end = chainedHarness();
    const ended = await end.run(WORK('{ commit: atEnd }'));
    await answer(end, ended);
    expect((await end.read(ended)).status).toBe('succeeded');
    expect(end.git.commits.map((commit) => commit.message.split('\n')[0])).toEqual(['Acoes']);

    const none = chainedHarness();
    const never = await none.run(WORK('{ commit: never }'));
    await answer(none, never);
    expect(none.git.commits).toEqual([]);
  });

  it('leaves no empty commit for a batch that changed nothing — S-114', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    h.git.dirtyAfterCommit = false;
    const runId = await h.run(WORK('{ commit: perItem }'));
    await answer(h, runId);
    const run = await h.read(runId);

    expect(h.git.commits).toEqual([]);
    expect(run.items.map((item) => item.commit)).toEqual([null, null]);
  });

  it('finds the commit a restart already made instead of making it again — S-115', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('{ commit: perItem }'));
    await answer(h, runId);
    const run = await h.read(runId);
    const item = run.items[0] as (typeof run.items)[number];
    const before = h.git.commits.length;

    const again = await h.runGit.commitItem(
      run,
      (await h.executor.loaded(runId))!.definition,
      item,
    );

    expect(again?.sha).toBe(item.commit?.['sha']);
    expect(h.git.commits).toHaveLength(before);
  });

  it('repeats a batch with its commit taken back; a conflict leaves it as it was — S-116', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('{ commit: perItem }'));
    await h.turn(runId, 'S1', { structured: NOTE });
    await h.controls.apply({ runId, userId: 'auth|owner', from: 'web' }, 'pause');
    await h.turn(runId, 'S2', { structured: NOTE });
    const caller = { runId, userId: 'auth|owner', from: 'web' as const };
    const sha = (await h.read(runId)).items[0]?.commit?.['sha'];

    h.git.conflicts = true;
    await expect(h.items.apply(caller, 0, 'retry', { revertCommit: true })).rejects.toThrow(
      WorkflowItemStateConflictError,
    );
    h.git.conflicts = false;
    await h.items.apply(caller, 0, 'retry', { revertCommit: true });
    const item = (await h.read(runId)).items[0];

    expect(h.git.reverted).toEqual([sha]);
    expect(item).toMatchObject({ status: 'pending', commit: { sha, reverted: true } });
  });

  it('refuses a second run of work in the same folder, naming the first — S-117, S-119', async () => {
    const h = chainedHarness();
    const first = await h.run(WORK('{ commit: perItem }', null, '[a, b]', PARALLEL));
    const workflowId = (await h.read(first)).workflowId as string;
    const again = () => h.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');

    await expect(again()).rejects.toThrow(WorkflowWorkspaceBusyError);
    await expect(again()).rejects.toMatchObject({ holder: first, folder: WORKSPACE });

    // Interrupted, it still holds the folder; ended, it lets it go.
    await new WorkflowBootRecovery(h.runs, h.executor, h.clock).recover();
    expect((await h.read(first)).status).toBe('interrupted');
    await expect(again()).rejects.toThrow(WorkflowWorkspaceBusyError);
    await h.controls.apply({ runId: first, userId: 'auth|owner', from: 'web' }, 'stop');
    await settle();
    expect((await h.read(first)).finishedAt).not.toBeNull();
    await expect(again()).resolves.toMatchObject({ runId: expect.any(String) });
  });

  it('runs two in their own worktrees, the folder untouched — S-118', async () => {
    const h = chainedHarness();
    const first = await h.run(
      WORK('{ commit: perItem, worktree: true }', null, '[a, b]', PARALLEL),
    );
    const workflowId = (await h.read(first)).workflowId as string;
    const second = await h.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');
    await h.executor.advance(second.runId as string);
    await settle();

    expect(h.git.worktrees.map((tree) => tree.folder)).toEqual([WORKSPACE, WORKSPACE]);
    const trees = h.git.worktrees.map((tree) => tree.path);
    expect(new Set(trees).size).toBe(2);
    // Inside the folder, where its project rules reach (D-89).
    for (const tree of trees) {
      expect(tree.startsWith(`${WORKSPACE}/.remote-claude/worktrees/`)).toBe(true);
    }
    expect(h.sessions.opened.map((opened) => opened.workspace)).toEqual(trees);
    expect((await h.read(first)).workFolder ?? null).toBeNull();
  });

  it('commits nothing in a folder that is no repository', async () => {
    const h = chainedHarness();
    h.git.repository = false;
    const runId = await h.run(WORK('{ commit: perItem }'));
    await answer(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.git).toMatchObject({ repository: false, branch: null });
    expect(h.git.commits).toEqual([]);
  });

  it('fails the run where it is when its git cannot be set up', async () => {
    const h = chainedHarness();
    h.git.failWith = new Error('git is gone');
    const runId = await h.run(WORK('{ commit: perItem }'));
    const run = await h.read(runId);

    expect(run.status).toBe('failed');
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'gitUnavailable' },
      open: true,
    });
  });

  it('a commit that fails leaves the batch done without one, and says so', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('{ commit: perItem }', null, '[a]'));
    await h.turn(runId, 'S1', { structured: NOTE });
    // The verification passed; its commit fails.
    expect((await h.read(runId)).status).toBe('succeeded');
    const other = chainedHarness();
    const failing = await other.run(WORK('{ commit: perItem }', null, '[a]'));
    other.git.failWith = new Error('index.lock');
    await other.turn(failing, 'S1', { structured: NOTE });
    const run = await other.read(failing);

    expect(run.items[0]).toMatchObject({ status: 'done', commit: null });
    expect(other.events.crashes).toHaveLength(1);
  });
});

describe('the preflight — plan 34, B-21', () => {
  it('asks everything it found in one decision, each with its recommendation — S-121, S-122, S-123, S-127', async () => {
    const h = chainedHarness();
    h.rules.verdicts.set('npm test', { outcome: 'ask', ruleId: null, uncovered: [] });
    h.git.branches.add('workflow/acoes-taken');
    const runId = await h.run(
      WORK(
        '{ commit: perItem, branch: workflow/acoes-taken }',
        '[rulesForCommands, workspaceClean, branch]',
      ),
    );
    const run = await h.read(runId);

    expect(run.wait?.kind).toBe('decision');
    expect(h.desk.opened).toHaveLength(1);
    expect(questionsOf(h)).toEqual(['rule:0', 'workspace', 'branch']);
    const [rule, workspace, branch] = h.desk.opened[0]?.questions ?? [];
    expect(rule).toMatchObject({
      promptParams: { command: 'npm test', folder: WORKSPACE },
      recommendation: { option: 'duringRun' },
    });
    expect((workspace?.['options'] as { id: string }[]).map((option) => option.id)).toEqual([
      'continue',
      'worktree',
      'cancel',
    ]);
    expect(branch).toMatchObject({ recommendation: { option: 'suffix' } });
    expect(h.git.branches.has('workflow/acoes-taken-2')).toBe(false);

    await decide(h, runId, { 'rule:0': 'duringRun', workspace: 'continue', branch: 'suffix' });
    const after = await h.read(runId);

    expect(h.rules.granted).toEqual([
      { commands: ['npm test'], folder: WORKSPACE, expiresAt: expect.any(Date) },
    ]);
    expect(after.git?.branch).toBe('workflow/acoes-taken-2');
    expect(after.steps[0]?.output?.['decisions']).toEqual([
      'rule npm test — duringRun',
      'workspace — continue',
      'branch — suffix',
    ]);
    // The rule for the run only goes with it, as a verification's does (D-90).
    expect(after.steps[0]?.output?.['rule']).toEqual({ ids: ['granted-0'], duringRun: true });
    const release = new VerificationRelease(h.runs, h.rules, { abort: vi.fn() } as never);
    expect(await release.ended(runId)).toBe(1);
    expect(h.rules.revoked).toEqual(['granted-0']);
  });

  it('keeps a rule granted always, and records none for the run — D-90', async () => {
    const h = chainedHarness();
    h.rules.verdicts.set('npm test', { outcome: 'ask', ruleId: null, uncovered: [] });
    const runId = await h.run(WORK('{ commit: perItem }', '[rulesForCommands]'));
    await decide(h, runId, { 'rule:0': 'always' });
    const after = await h.read(runId);

    expect(h.rules.granted).toEqual([
      { commands: ['npm test'], folder: WORKSPACE, expiresAt: null },
    ]);
    expect(after.steps[0]?.output?.['rule']).toBeUndefined();
    const release = new VerificationRelease(h.runs, h.rules, { abort: vi.fn() } as never);
    expect(await release.ended(runId)).toBe(0);
  });

  it('reuses the branch, or takes a worktree, as answered', async () => {
    const h = chainedHarness();
    h.git.branches.add('workflow/acoes-taken');
    const runId = await h.run(
      WORK('{ commit: perItem, branch: workflow/acoes-taken }', '[workspaceClean, branch]'),
    );
    await decide(h, runId, { workspace: 'worktree', branch: 'reuse' });

    expect(h.git.worktrees).toEqual([
      expect.objectContaining({ folder: WORKSPACE, branch: 'workflow/acoes-taken' }),
    ]);

    const other = chainedHarness();
    other.git.branches.add('workflow/acoes-taken');
    other.git.changes = [];
    const reused = await other.run(
      WORK('{ commit: perItem, branch: workflow/acoes-taken }', '[branch]'),
    );
    await decide(other, reused, { branch: 'reuse' });
    expect((await other.read(reused)).git?.branch).toBe('workflow/acoes-taken');
  });

  it('estimates from the last runs, and says when it cannot — S-124', async () => {
    const h = chainedHarness();
    const flow = WORK('{ commit: never }', '[budget]', '[a, b, c]', 'limits: { maxCostUsd: 1 }');
    vi.spyOn(h.runs, 'recentCosts').mockResolvedValue([
      { cost: '2', batches: 2 },
      { cost: '0', batches: 0 },
    ]);
    const runId = await h.run(flow);
    expect(h.desk.opened[0]?.questions[0]).toMatchObject({
      id: 'budget',
      promptParams: { estimate: '3.00', budget: '1.00', batches: 3 },
      recommendation: { option: 'raise' },
    });
    await decide(h, runId, { budget: 'raise' });
    expect((await h.read(runId)).limits['maxCostUsd']).toBe('3.00');

    const none = chainedHarness();
    const quiet = await none.run(flow);
    expect(none.desk.opened).toEqual([]);
    expect((await none.read(quiet)).steps[0]?.output?.['warnings']).toEqual([
      { kind: 'budgetNoHistory', params: {} },
    ]);
  });

  it('warns of no free session, of a denied command and of no repository — S-125, S-109', async () => {
    const h = chainedHarness();
    h.sessions.capacity = 0;
    h.git.repository = false;
    h.rules.verdicts.set('npm test', { outcome: 'deny', ruleId: 'd', uncovered: [] });
    const runId = await h.run(
      WORK('{ commit: perItem }', '[rulesForCommands, workspaceClean, sessionsAvailable]'),
    );
    const warnings = (await h.read(runId)).steps[0]?.output?.['warnings'];

    expect(warnings).toEqual([
      { kind: 'commandDenied', params: { command: 'npm test' } },
      { kind: 'notGit', params: { folder: WORKSPACE } },
      { kind: 'noSessionFree', params: {} },
    ]);
  });

  it('asks for an identity rather than inventing one (D-22)', async () => {
    const h = chainedHarness();
    h.git.identity = null;
    h.git.changes = [];
    await h.run(WORK('{ commit: perItem }', '[workspaceClean]'));

    expect(questionsOf(h)).toEqual(['identity']);
  });

  it('a review session asks what it found, in its own words — S-126, S-128', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    const runId = await h.run(
      steps(
        `  preflight: { action: preflight, checks: [review], review: "leia specs/a.md" }\n` +
          TOP('faça. Decidido: {{ steps.preflight.output.decisions | bullets }}'),
      ),
    );
    expect(h.sessions.opened[0]).toMatchObject({ permissions: 'read-only', workspace: WORKSPACE });
    expect(h.sessions.prompts[0]?.text).toContain('leia specs/a.md');
    await h.turn(runId, 'S1', {
      structured: {
        ambiguities: [
          { question: 'Qual banco?', options: ['pg', 'sqlite'], recommended: 'pg', why: 'já usa' },
          { question: 'Cache?', options: ['sim', 'não'], recommended: 'talvez' },
        ],
      },
    });
    expect(h.sessions.closed).toContain('S1');
    const [first, second] = h.desk.opened[0]?.questions ?? [];
    expect(first).toMatchObject({
      prompt: 'Qual banco?',
      options: [
        { id: 'o1', label: 'pg' },
        { id: 'o2', label: 'sqlite' },
      ],
      recommendation: { option: 'o1', why: 'já usa' },
    });
    expect(second?.['recommendation']).toBeUndefined();

    await decide(h, runId, { 'review:0': 'o2', 'review:1': 'o1' });
    expect(h.sessions.prompts.at(-1)?.text).toContain('Qual banco?: sqlite');
    expect(h.sessions.prompts.at(-1)?.text).toContain('Cache?: sim');
  });

  it('a review that answered nothing usable asks nothing', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    const runId = await h.run(
      steps(`  preflight: { action: preflight, checks: [review] }\n` + TOP('faça')),
    );
    await h.turn(runId, 'S1', { structured: { wrong: true } });

    expect(h.desk.opened).toEqual([]);
    expect((await h.read(runId)).steps[0]?.status).toBe('succeeded');
  });

  it('with nothing found goes straight to the first batch — S-129', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    const runId = await h.run(
      WORK('{ commit: perItem }', '[rulesForCommands, workspaceClean, branch, budget]', '[a]'),
    );

    expect(h.desk.opened).toEqual([]);
    expect((await h.read(runId)).steps.map((entry) => entry.step)).toEqual([
      'preflight',
      'each',
      'implement',
    ]);
  });

  it('cancel in any question stops the run before its branch — S-130', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('{ commit: perItem }', '[workspaceClean]'));
    await decide(h, runId, { workspace: 'cancel' });
    const run = await h.read(runId);

    expect(run.status).toBe('stopped');
    expect([...h.git.branches]).toEqual(['main']);
    expect(run.git ?? null).toBeNull();
  });

  it('a decision withdrawn stops it too', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('{ commit: perItem }', '[workspaceClean]'));
    const waiting = await h.read(runId);
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: String(waiting.wait?.reference),
      data: { status: 'superseded', answers: [] },
    });
    await settle();

    expect((await h.read(runId)).status).toBe('stopped');
  });
});
