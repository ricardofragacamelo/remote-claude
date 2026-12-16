import { describe, expect, it, vi } from 'vitest';

import { PROFILE_FROM, RunAutonomy, RunGit } from '@application/workflow';
import type { RunItemRecord, WorkflowRunRemediations } from '@application/workflow';
import {
  defaultBranchOf,
  firstFolderOf,
  gitPolicyOf,
  runError,
  workFolderOf,
} from '@domain/workflow';
import { aStep, WORKFLOW_NOW } from '../../../support/builders/workflow.builder';
import { run } from '../../../support/workflow/action-context';
import { steps } from '../../../support/workflow/actions-harness';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import { NOTE, WORKSPACE } from '../../../support/workflow/chained-flows';
import { FakeGit } from '../../../support/workflow/fake-git';
import { settle } from '../../../support/workflow/engine-harness';
import { definitionOf } from '../../../support/workflow/workflows';

const TOP = (workspace: string) =>
  `  work:\n    action: session.start\n    workspace: "${workspace}"\n    prompt: faça\n    permissions: rules-then-human\n`;

describe('the folder and the policy of a run of work — plan 34, B-20', () => {
  const inputs = { dir: '/home/user' };

  it('reads the folder of the first step that names one, from the inputs only', () => {
    const at = (workspace: string, git = 'git: { commit: perItem }') =>
      definitionOf(steps(TOP(workspace), git)).definition;

    expect(workFolderOf(at('{{ inputs.dir }}/app'), { inputs })).toBe('/home/user/app');
    expect(workFolderOf(at('{{ inputs.dir }}/app'), { inputs: {} })).toBeNull();
    expect(workFolderOf(at('{{ inputs.dir.deep }}/app'), { inputs })).toBeNull();
    expect(workFolderOf(at('{{ steps.x.output.dir }}'), { inputs })).toBeNull();
    expect(workFolderOf(at('{{ inputs.dir }}/app', ''), { inputs })).toBeNull();
    expect(firstFolderOf(at('{{ inputs.dir }}/app', ''), { inputs })).toBe('/home/user/app');
    expect(
      firstFolderOf(definitionOf(steps('  tell: { action: notify, message: m }\n')).definition, {
        inputs,
      }),
    ).toBeNull();
  });

  it('reads the policy of git, and names a branch when the workflow names none', () => {
    expect(gitPolicyOf(undefined)).toBeNull();
    expect(gitPolicyOf(['perItem'])).toBeNull();
    expect(gitPolicyOf({ commit: 'sometimes', worktree: 'yes' })).toEqual({
      branch: null,
      commit: 'perItem',
      worktree: false,
    });
    expect(defaultBranchOf('Implementar Ação!', 'run-01ABCDEFGH')).toBe(
      'workflow/implementar-acao-ABCDEFGH',
    );
    expect(defaultBranchOf('!!!', 'x')).toBe('workflow/run-x');
  });
});

describe('the git of a run, at its edges — plan 34, B-20', () => {
  const git = new FakeGit();
  const runGit = new RunGit(git, null, { now: () => WORKFLOW_NOW });
  const definition = (text: string) => definitionOf(steps(TOP(WORKSPACE), text)).definition;
  const batch = (commit: Record<string, unknown> | null): RunItemRecord => ({
    loop: 'each',
    loopSeq: 1,
    index: 0,
    label: 'a',
    labelOrigin: 'user',
    value: 'a',
    status: 'done',
    attempts: 0,
    visits: 1,
    startedAt: WORKFLOW_NOW,
    finishedAt: WORKFLOW_NOW,
    handoff: null,
    verification: null,
    commit,
  });

  it('sets nothing up with no policy or no folder, and names the branch by its template', async () => {
    expect(await runGit.prepare(run(), definition(''))).toMatchObject({ repository: false });
    const noFolder = definitionOf(
      steps('  tell: { action: notify, message: m }\n', 'git: { commit: perItem }'),
    ).definition;
    expect(await runGit.prepare(run(), noFolder)).toMatchObject({ repository: false, origin: '' });

    const named = await runGit.prepare(
      run({ inputs: { ticket: 'T-7' } }),
      definition('git: { branch: "feat/{{ inputs.ticket }}-{{ run.short }}" }'),
    );
    expect(named.branch).toMatch(/^feat\/T-7-/);
  });

  it('reverts nothing it has no commit, git or repository for, and commits nothing without a branch', async () => {
    const plain = run();
    expect(await runGit.revertItem(plain, batch(null))).toBeNull();
    const reverted = { sha: 'abc1234', branch: 'b', message: 'm', reverted: true };
    expect(await runGit.revertItem(plain, batch(reverted))).toEqual(reverted);
    const kept = { sha: 'abc1234', branch: 'b', message: 'm' };
    expect(await runGit.revertItem(plain, batch(kept))).toEqual(kept);
    const noRepo = run({
      git: { repository: false, origin: '/x', folder: '/x', branch: null, worktree: false },
    });
    expect(await runGit.revertItem(noRepo, batch(kept))).toEqual(kept);
    expect(await runGit.commitItem(noRepo, definition('git: {}'), batch(null))).toBeNull();
    expect(await runGit.commitEnd(noRepo, definition('git: { commit: atEnd }'))).toBeNull();
  });
});

describe('the profile, at its edges — plan 34, B-22', () => {
  const remediations = { apply: () => Promise.resolve() } as unknown as WorkflowRunRemediations;
  const autonomy = new RunAutonomy(remediations);
  const autonomous = definitionOf(steps(TOP(WORKSPACE), 'autonomy: autonomous')).definition;
  const offered = {
    available: ['retry', 'retryWithGuidance', 'resumeConversation', 'stop'],
    allowed: null,
    canResume: true,
  };
  const diagnosis = {
    probableCause: 'x',
    evidence: [],
    confidence: 'high' as const,
    suggestedRemediation: 'retryWithGuidance',
    guidance: 'g',
  };

  it('tries once per batch: a batch already retried by the profile goes to the person', () => {
    const failed = aStep(3, {
      item: { index: 0, value: 'a' },
      error: runError({ kind: 'verificationFailed', diagnosis }, offered) as never,
    });
    const before = aStep(2, { item: { index: 0, value: 'a' } });
    const remediation = {
      id: 'r',
      errorSeq: 2,
      action: 'retryWithGuidance',
      text: 'g',
      by: 'auth|owner',
      from: PROFILE_FROM,
      at: WORKFLOW_NOW,
      outcome: 'applied' as const,
    };

    expect(autonomy.remedyOf(run({ steps: [before, failed] }), autonomous, failed)).not.toBeNull();
    expect(
      autonomy.remedyOf(
        run({ steps: [before, failed], remediations: [remediation] }),
        autonomous,
        failed,
      ),
    ).toBeNull();
    expect(
      autonomy.remedyOf(
        run({ steps: [aStep(2), failed], remediations: [{ ...remediation, errorSeq: 9 }] }),
        autonomous,
        failed,
      ),
    ).not.toBeNull();
  });

  it('resumes after a restart with the conversation when it can, and never a closed error', () => {
    const interrupted = aStep(1, {
      error: runError({ kind: 'interrupted' }, offered) as never,
    });
    expect(
      autonomy.restartOf(run({ steps: [interrupted] }), autonomous, interrupted),
    ).toMatchObject({
      action: 'resumeConversation',
    });
    const closed = aStep(1, {
      error: { ...runError({ kind: 'interrupted' }, offered), open: false } as never,
    });
    expect(autonomy.restartOf(run({ steps: [closed] }), autonomous, closed)).toBeNull();
    const bare = aStep(1, {
      error: runError(
        { kind: 'interrupted' },
        { available: ['stop'], allowed: null, canResume: false },
      ) as never,
    });
    expect(autonomy.restartOf(run({ steps: [bare] }), autonomous, bare)).toBeNull();
  });
});

describe('the preflight, at its edges — plan 34, B-21', () => {
  const flow = (preflight: string, rest: string, head = 'git: { commit: perItem }') =>
    steps(`  preflight: { action: preflight${preflight} }\n${rest}`, head);
  const check = `  check: { action: verify, command: "{{ steps.preflight.status }}", workspace: ${WORKSPACE} }\n`;

  it('asks the rules for the commands it declares and the ones it can read now, once each', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    h.rules.verdicts.set('make lint', { outcome: 'ask', ruleId: null, uncovered: [] });
    h.rules.verdicts.set('npm test', { outcome: 'ask', ruleId: null, uncovered: [] });
    const runId = await h.run(
      flow(
        ', checks: [rulesForCommands], commands: ["make lint", "make lint", "   "]',
        TOP(WORKSPACE) + check,
        'git: { commit: perItem }\nverify: npm test',
      ),
    );
    const questions = h.desk.opened[0]?.questions ?? [];

    expect(questions.map((question) => question['promptParams'])).toEqual([
      { command: 'npm test', folder: WORKSPACE },
      { command: 'make lint', folder: WORKSPACE },
    ]);
    // An answer left out takes the recommendation; "always" keeps the rule.
    const waiting = await h.read(runId);
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: String(waiting.wait?.reference),
      data: { status: 'answered', answers: [{ questionId: 'rule:1', selected: ['always'] }] },
    });
    await settle();
    expect(h.rules.granted.map((grant) => [grant.commands[0], grant.expiresAt === null])).toEqual([
      ['npm test', false],
      ['make lint', true],
    ]);
  });

  it('estimates nothing without a known count of batches; with no history, says so', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    const loop = (items: string) =>
      `  each:\n    action: foreach\n    items: ${items}\n    steps:\n      do: { action: notify, message: m }\n`;
    // No limit of cost, nothing to hold an estimate to (plan 32, S-260).
    const open = await h.run(flow(', checks: [budget]', TOP(WORKSPACE) + loop('[a]'), ''));
    const plain = await h.run(
      flow(', checks: [budget]', TOP(WORKSPACE) + loop('[a]'), 'limits: { maxCostUsd: 2 }'),
    );
    const counted = await h.run(
      flow(
        ', checks: [budget]',
        TOP(WORKSPACE) + loop('"{{ inputs.list }}"'),
        'limits: { maxCostUsd: 2 }',
      ),
    );

    expect(h.desk.opened).toEqual([]);
    expect((await h.read(counted)).steps[0]?.output?.['warnings']).toEqual([]);
    expect((await h.read(open)).steps[0]?.output?.['warnings']).toEqual([]);
    expect((await h.read(plain)).steps[0]?.output?.['warnings']).toEqual([
      { kind: 'budgetNoHistory', params: {} },
    ]);
  });

  it('opens no review without a folder, and a decision with no folder has no evidence', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      steps('  preflight: { action: preflight, checks: [review, sessionsAvailable] }\n'),
    );

    expect(h.sessions.opened).toEqual([]);
    expect((await h.read(runId)).status).toBe('succeeded');
  });

  it('a turn that comes with no session of its own still asks', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    const runId = await h.run(flow(', checks: [review]', TOP(WORKSPACE), ''));
    await h.executor.wake(runId, {
      kind: 'turn',
      reference: 'S1',
      data: { outcome: 'failed', structured: null },
    });
    await settle();

    expect(h.sessions.closed).toContain('S1');
    expect((await h.read(runId)).steps.map((entry) => entry.step)).toEqual(['preflight', 'work']);
    await h.turn(runId, 'S2', { structured: NOTE });
  });

  it('with no checks named, looks at all but the review; a folder with no git policy is still looked at', async () => {
    const h = chainedHarness();
    h.sessions.capacity = 0;
    const runId = await h.run(flow('', TOP(WORKSPACE), ''));

    expect(h.sessions.opened).toEqual([]);
    expect((await h.read(runId)).wait?.kind).toBe('decision');
    expect(h.desk.opened[0]?.questions.map((question) => question['id'])).toEqual(['workspace']);
  });

  it('a budget the estimate stays under asks nothing', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    vi.spyOn(h.runs, 'recentCosts').mockResolvedValue([{ cost: '0.1', batches: 1 }]);
    const loop = `  each:\n    action: foreach\n    items: [a, b]\n    steps:\n      do: { action: notify, message: m }\n`;
    const runId = await h.run(flow(', checks: [budget]', TOP(WORKSPACE) + loop, ''));

    expect(h.desk.opened).toEqual([]);
    expect((await h.read(runId)).steps[0]?.output?.['warnings']).toEqual([]);
  });

  it('a review answered without a choice, or outside its options, is said as it came', async () => {
    const h = chainedHarness();
    h.git.changes = [];
    const runId = await h.run(flow(', checks: [review]', TOP(WORKSPACE), ''));
    await h.turn(runId, 'S1', {
      structured: {
        ambiguities: [
          { question: 'A?', options: ['x', 'y'], recommended: 'z' },
          { question: 'B?', options: ['x', 'y'], recommended: 'y' },
        ],
      },
    });
    const waiting = await h.read(runId);
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: String(waiting.wait?.reference),
      data: {
        status: 'answered',
        answers: [
          { questionId: 'review:0', selected: [] },
          { questionId: 'review:1', selected: ['o9'] },
        ],
      },
    });
    await settle();

    expect((await h.read(runId)).steps[0]?.output?.['decisions']).toEqual(['A?: ', 'B?: o9']);
  });

  it('an answer with no answers stops the run', async () => {
    const h = chainedHarness();
    const runId = await h.run(flow(', checks: [workspaceClean]', TOP(WORKSPACE)));
    const waiting = await h.read(runId);
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: String(waiting.wait?.reference),
      data: { status: 'expired' },
    });
    await settle();

    expect((await h.read(runId)).status).toBe('stopped');
  });
});
