import { describe, expect, it, vi } from 'vitest';

import { DiagnoseAction, RunEscalations, WorkRemediations } from '@application/workflow';
import type { RunItemRecord } from '@application/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import {
  runError,
  WorkflowInputsInvalidError,
  WorkflowItemStateConflictError,
  WorkflowRemediationStaleError,
  WorkflowRunNotFoundError,
  WorkflowRunStateConflictError,
} from '@domain/workflow';
import { WORKFLOW_NOW, aStep } from '../../../support/builders/workflow.builder';
import { context, run, step } from '../../../support/workflow/action-context';
import { FakeDesk, FakeWorkflowSessions, steps } from '../../../support/workflow/actions-harness';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import { settle } from '../../../support/workflow/engine-harness';
import { CEILINGS, definitionOf } from '../../../support/workflow/workflows';

const WORKSPACE = '/home/user/project';
const OFFERED = {
  available: ['retry', 'retryWithGuidance', 'stop'],
  allowed: null,
  canResume: false,
};
const failedCheck = (overrides: Record<string, unknown> = {}) =>
  runError({ kind: 'verificationFailed', params: { exitCode: '1' }, ...overrides }, OFFERED);

/** A verification at the top of the flow, with nothing to fix it. */
const TOP = steps(
  `  check: { action: verify, command: npm test, workspace: ${WORKSPACE}, maxVisits: 3 }\n`,
);

const caller = (runId: string) => ({ runId, userId: 'auth|owner', from: 'web' as const });

describe('diagnose, by hand — plan 34, B-15', () => {
  const sessionEntry = aStep(1, {
    step: 'work',
    action: 'session.start',
    status: 'succeeded',
    session: { id: 'S9', conversation: null, title: null, workspace: WORKSPACE },
  });

  it('diagnoses the error of the step it names, at the top, with no summary to show', async () => {
    const sessions = new FakeWorkflowSessions();
    const named = step({ error: 'work' }, 'why', 'diagnose');
    const failed = aStep(2, { step: 'work', error: failedCheck() as never, status: 'failed' });
    const later = aStep(4, { step: 'work', error: failedCheck() as never, status: 'failed' });
    const outcome = await new DiagnoseAction(sessions).start(
      context({}, { step: named, seq: 3, run: run({ steps: [sessionEntry, failed, later] }) }),
    );

    expect(outcome).toMatchObject({ kind: 'waiting', wait: { kind: 'turn' } });
    expect(sessions.opened[0]).toMatchObject({ item: null, permissions: 'read-only' });
    expect(sessions.prompts[0]?.text).toContain('<<<\n\n>>>');
  });

  it('a cause that is no error is unknown', async () => {
    const sessions = new FakeWorkflowSessions();
    sessions.failWith = 'odd' as unknown as Error;
    const failed = aStep(2, { step: 'work', error: failedCheck() as never, status: 'failed' });
    const outcome = await new DiagnoseAction(sessions).start(
      context({}, { seq: 3, run: run({ steps: [sessionEntry, failed] }) }),
    );

    expect(outcome).toMatchObject({
      kind: 'failed',
      error: { params: { undiagnosed: 'unknown' } },
    });
  });

  it('resumed by what is not a turn, with no session, the error goes on undiagnosed', async () => {
    const failed = aStep(2, { step: 'work', error: failedCheck() as never, status: 'failed' });
    const outcome = await new DiagnoseAction(new FakeWorkflowSessions()).resume(
      context({}, { seq: 3, run: run({ steps: [failed] }) }),
      { kind: 'decision', reference: null, data: {} },
    );

    expect(outcome).toMatchObject({ kind: 'failed', error: { diagnosis: null }, escalate: true });
  });

  it('a diagnosis that suggests nothing suggests nothing', async () => {
    const sessions = new FakeWorkflowSessions();
    const failed = aStep(2, { step: 'work', error: failedCheck() as never, status: 'failed' });
    const at = context({}, { seq: 3, run: run({ steps: [failed] }) });
    const outcome = await new DiagnoseAction(sessions).resume(at, {
      kind: 'turn',
      reference: 'S1',
      data: {
        outcome: 'completed',
        structured: { probableCause: 'x', evidence: [], confidence: 'low', guidance: 'g' },
      },
    });

    expect(outcome).toMatchObject({ error: { diagnosis: { suggestedRemediation: null } } });
  });
});

describe('the decision of an escalation, by hand — plan 34, B-18', () => {
  const definition = { engine: null, steps: new Map() } as unknown as WorkflowDefinition;

  it('opens nothing for an error already closed, or none', async () => {
    const desk = new FakeDesk();
    const escalations = new RunEscalations(desk);
    const closed = { ...failedCheck(), open: false };

    expect(
      await escalations.open(run(), definition, aStep(1, { error: closed as never })),
    ).toBeNull();
    expect(await escalations.open(run(), definition, aStep(1))).toBeNull();
    expect(desk.opened).toEqual([]);
  });

  it('at the top it names no batch, and recommends another remediation without a text', async () => {
    const desk = new FakeDesk();
    const diagnosis = {
      probableCause: 'flaky',
      evidence: [],
      confidence: 'medium' as const,
      suggestedRemediation: 'retry',
      guidance: 'again',
    };
    const error = failedCheck({ diagnosis });
    await new RunEscalations(desk).open(run(), definition, aStep(1, { error: error as never }));

    expect(desk.opened[0]?.titleParams).toMatchObject({ item: '' });
    expect(desk.opened[0]?.questions[0]?.['recommendation']).toEqual({
      option: 'retry',
      why: 'flaky',
      confidence: 'medium',
    });
  });
});

describe('the remediations at the top of a flow — plan 34, B-16', () => {
  async function failedAtTop(h: ReturnType<typeof chainedHarness>) {
    h.fake.queue.push({ exitCode: 1, output: '✕\n' });
    const runId = await h.run(TOP);
    const run = await h.read(runId);
    return { runId, seq: run.steps.at(-1)?.seq as number };
  }
  const remedy = (
    h: ReturnType<typeof chainedHarness>,
    runId: string,
    error: number,
    action: string,
    extra: Record<string, unknown> = {},
  ) => h.remediations.apply({ runId, userId: 'auth|owner', error, action, from: 'web', ...extra });

  it('retryWithGuidance runs the step itself again, with one more visit', async () => {
    const h = chainedHarness();
    const { runId, seq } = await failedAtTop(h);
    await remedy(h, runId, seq, 'retryWithGuidance', { text: 'olhe o cache' });
    await settle();
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.limits['visits']).toEqual({ check: 4 });
    expect(run.steps.at(-1)?.guidance).toBe('olhe o cache');
  });

  it('skipItem with no batch is not offered, resumeFrom goes on with no batch, takeOver pauses — D-98', async () => {
    const h = chainedHarness();
    const { runId, seq } = await failedAtTop(h);
    const record = await h.read(runId);
    expect(record.steps.find((entry) => entry.seq === seq)?.error?.remediations).not.toContain(
      'skipItem',
    );
    await expect(remedy(h, runId, seq, 'skipItem')).rejects.toThrow(WorkflowRemediationStaleError);
    await remedy(h, runId, seq, 'takeOver');
    expect((await h.read(runId)).status).toBe('paused');

    const other = chainedHarness();
    const failed = await failedAtTop(other);
    await remedy(other, failed.runId, failed.seq, 'resumeFrom', { step: 'check' });
    await settle();
    expect((await other.read(failed.runId)).status).toBe('succeeded');
  });

  it('editAndResume needs a newer valid version of the same workflow', async () => {
    const h = chainedHarness();
    const { runId, seq } = await failedAtTop(h);
    await expect(remedy(h, runId, seq, 'editAndResume', { step: 'check' })).rejects.toThrow(
      WorkflowInputsInvalidError,
    );
    await expect(
      remedy(h, runId, seq, 'editAndResume', { version: 1, step: 'check' }),
    ).rejects.toThrow(WorkflowInputsInvalidError);
  });

  it('a tool refused in a session grants its rule in the session’s folder', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      steps(
        `  work:\n    action: session.start\n    workspace: ${WORKSPACE}\n    prompt: faça\n    permissions: rules-then-human\n    output: handoff\n`,
      ),
    );
    await h.turn(runId, 'S1', {
      structured: {
        status: 'blocked',
        summary: 's',
        filesChanged: [],
        decisionsTaken: [],
        remaining: [],
        openIssues: [],
        needsDecision: [],
      },
      denied: ['shell.run'],
    });
    const seq = (await h.read(runId)).steps.at(-1)?.seq as number;
    await remedy(h, runId, seq, 'grantRuleAndRetry', {
      rule: { pattern: 'shell(make)', scope: 'always' },
    });

    expect(h.rules.rules[0]).toMatchObject({ folder: WORKSPACE, scope: 'always' });
  });
});

describe('resuming a loop from a batch — plan 34, S-85', () => {
  const THREE = steps(
    `  each:\n    action: foreach\n    items: [a, b, c]\n    onItemFailure: escalate\n    steps:\n      check: { action: verify, command: npm test, workspace: ${WORKSPACE}, maxVisits: 3 }\n`,
  );

  it('refuses a batch already done, and goes on from the one asked', async () => {
    const h = chainedHarness();
    h.fake.queue.push({ exitCode: 0 }, { exitCode: 1, output: '✕\n' });
    const runId = await h.run(THREE);
    const seq = (await h.read(runId)).steps.at(-1)?.seq as number;
    const remedy = (item: number) =>
      h.remediations.apply({
        runId,
        userId: 'auth|owner',
        error: seq,
        action: 'resumeFrom',
        step: 'check',
        item,
        from: 'web',
      });

    await expect(remedy(0)).rejects.toThrow(WorkflowItemStateConflictError);
    await remedy(1);
    await settle();
    const after = await h.read(runId);

    expect(after.status).toBe('succeeded');
    expect(after.items.map((item) => item.status)).toEqual(['done', 'done', 'done']);
  });

  it('sends the later batches that had started back to wait', () => {
    const { definition } = definitionOf(THREE);
    const batch = (index: number, status: RunItemRecord['status'], started: boolean) => ({
      loop: 'each',
      loopSeq: 1,
      index,
      label: null,
      labelOrigin: 'user' as const,
      value: index,
      status,
      attempts: 0,
      visits: 0,
      startedAt: started ? WORKFLOW_NOW : null,
      finishedAt: null,
      handoff: null,
      verification: null,
      commit: null,
    });
    const stored = run({
      steps: [aStep(1, { step: 'each', action: 'foreach' })],
      items: [batch(0, 'failed', true), batch(1, 'running', true), batch(2, 'pending', false)],
    });
    const change = new WorkRemediations({
      workflows: null,
      rules: null,
      ceilings: CEILINGS,
      home: '/home/user',
    }).resumed(stored, definition, 'check', 0, WORKFLOW_NOW);

    expect(change.items?.map((item) => [item.index, item.status])).toEqual([
      [0, 'running'],
      [1, 'pending'],
    ]);
  });
});

describe('the controls of a batch, at their edges — plan 34, B-17', () => {
  const WORK = steps(
    `  each:\n    action: foreach\n    items: [a, b]\n    steps:\n      work:\n        action: session.start\n        workspace: ${WORKSPACE}\n        prompt: faça\n        permissions: rules-then-human\n`,
  );

  it('a run that is not the caller’s is 404', async () => {
    const h = chainedHarness();

    await expect(h.items.apply(caller('nope'), 0, 'skip')).rejects.toThrow(
      WorkflowRunNotFoundError,
    );
  });

  it('takes over a batch of a paused run, hands it back done, and the loop goes on — S-88', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK);
    await expect(h.items.apply(caller(runId), 0, 'takeover')).rejects.toThrow(
      WorkflowItemStateConflictError,
    );
    await h.controls.apply(caller(runId), 'pause');
    await h.turn(runId, 'S1');
    await h.items.apply(caller(runId), 1, 'takeover');
    const taken = await h.read(runId);
    expect(taken.items.map((item) => item.status)).toEqual(['done', 'blocked']);

    await h.items.apply(caller(runId), 1, 'handback');
    await settle();
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => item.status)).toEqual(['done', 'done']);
  });

  it('skips a blocked batch with nothing open, and the loop goes on', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK);
    await h.controls.apply(caller(runId), 'pause');
    await h.turn(runId, 'S1');
    await h.items.apply(caller(runId), 1, 'takeover');
    await h.items.apply(caller(runId), 1, 'skip');
    await expect(h.items.apply(caller(runId), 0, 'skip')).rejects.toThrow(
      WorkflowItemStateConflictError,
    );
    await settle();

    expect((await h.read(runId)).items.map((item) => item.status)).toEqual(['done', 'skipped']);
  });

  it('a control another write overtook is a conflict', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK);
    vi.spyOn(h.executor, 'write').mockResolvedValueOnce(null);

    await expect(h.items.apply(caller(runId), 1, 'skip')).rejects.toThrow(
      WorkflowRunStateConflictError,
    );
  });

  it('skips a batch with an open error through its remediation, from the web when unsaid', async () => {
    const h = chainedHarness();
    h.fake.queue.push({ exitCode: 1, output: '✕\n' });
    const runId = await h.run(
      steps(
        `  each:\n    action: foreach\n    items: [a, b]\n    steps:\n      check: { action: verify, command: npm test, workspace: ${WORKSPACE} }\n`,
      ),
    );
    await h.items.apply({ runId, userId: 'auth|owner', from: null }, 0, 'skip');
    await settle();
    const run = await h.read(runId);

    expect(run.remediations.at(-1)).toMatchObject({ action: 'skipItem', from: 'web' });
    expect(run.items.map((item) => item.status)).toEqual(['skipped', 'done']);
  });
});
