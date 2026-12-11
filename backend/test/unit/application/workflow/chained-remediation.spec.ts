import { describe, expect, it } from 'vitest';

import { remediationKey, RunEscalations } from '@application/workflow';
import type {
  DecisionDesk,
  RunStepRecord,
  StoredRun,
  WorkflowDecisionRequest,
} from '@application/workflow';
import {
  runError,
  runErrorOf,
  validateSemantics,
  WorkflowInputsInvalidError,
  WorkflowItemNotFoundError,
  WorkflowItemStateConflictError,
  WorkflowRemediationStaleError,
  WorkflowStepNotFoundError,
} from '@domain/workflow';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import { settle } from '../../../support/workflow/engine-harness';
import { steps } from '../../../support/workflow/actions-harness';
import { definitionOf, keysOf, snapshot } from '../../../support/workflow/workflows';
import { aStep, WORKFLOW_NOW, WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import {
  answerSessions,
  DIAGNOSIS,
  fail,
  NOTE,
  WORK,
  WORKSPACE,
} from '../../../support/workflow/chained-flows';
import type { Harness } from '../../../support/workflow/chained-flows';

/** A batch that only verifies — its refusal stays the error of the run. */
const GRANT = steps(
  `  each:\n    action: foreach\n    items: [a]\n    steps:\n      check: { action: verify, command: npm test, workspace: ${WORKSPACE} }\n`,
);

describe('fixing and no progress — plan 34, B-14', () => {
  it('a failed verification is fixed by a new session with the summary, then passes — S-68', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ conta errado\n'), { exitCode: 0 }, { exitCode: 0 });
    const runId = await h.run(WORK());
    await answerSessions(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    const fix = h.sessions.prompts.find((prompt) => prompt.text.startsWith('corrija a'));
    expect(fix?.text).toContain('✕ conta errado');
    expect(run.items.map((item) => [item.status, item.attempts])).toEqual([
      ['done', 1],
      ['done', 0],
    ]);
  });

  it('three failures that differ use the fixes up, and the diagnosis escalates them — S-69, S-76, S-101', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ um\n'), fail('✕ dois\n'), fail('✕ três\n'), fail('✕ quatro\n'));
    const runId = await h.run(
      WORK('[a]').replace(
        'trigger: { on: manual }',
        'trigger: { on: manual }\nnotifyOn: [itemFailed]',
      ),
    );
    await answerSessions(h, runId);
    const run = await h.read(runId);
    const raised = run.steps.at(-1);

    expect(run.status).toBe('failed');
    expect(h.sessions.opened.filter((opened) => opened.permissions === 'read-only')).toHaveLength(
      1,
    );
    expect(raised?.action).toBe('diagnose');
    expect(runErrorOf(raised?.error ?? null)).toMatchObject({
      kind: 'verificationFailed',
      params: { step: 'check' },
      diagnosis: { probableCause: 'o mock do relógio', suggestedRemediation: 'retryWithGuidance' },
      open: true,
    });
    expect(run.items[0]?.status).toBe('blocked');
    // The decision of the escalation: the remediations as options, the diagnosis recommending.
    const decision = h.desk.opened.at(-1);
    expect(decision).toMatchObject({
      escalation: true,
      titleKey: 'workflow.decision.escalatedTitle',
    });
    expect(decision?.questions[0]).toMatchObject({
      recommendation: { option: 'retryWithGuidance', text: 'use o relógio falso' },
    });
    const options = decision?.questions[0]?.['options'] as {
      id: string;
      labelKey: string;
      prefill?: string;
    }[];
    expect(options.map((option) => option.id)).toEqual([
      'retryWithGuidance',
      'retry',
      'skipItem',
      'stop',
    ]);
    expect(options[0]).toMatchObject({
      labelKey: remediationKey('retryWithGuidance'),
      prefill: 'use o relógio falso',
    });
    expect(run.decisions.map((link) => link.stepSeq)).toContain(raised?.seq);
    // The person is told the batch failed: it waits for them (S-103).
    expect(h.events.notices.filter((notice) => notice.kind === 'itemFailed')).toHaveLength(1);
  });

  it('the same failure twice escalates before the third try, diagnosed first — S-70, S-79', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ conta (12 ms)\n'), fail('✕ conta (87 ms)\n'));
    const runId = await h.run(WORK('[a]'));
    await answerSessions(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('failed');
    expect(h.fake.asked).toHaveLength(2);
    // The batch has a diagnosis: the person is asked with it (D-95).
    expect(run.steps.slice(-2).map((entry) => entry.step)).toEqual(['check', 'diagnose']);
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({
      kind: 'noProgress',
      params: { step: 'check', cause: 'sameFailure' },
      log: 'check-1-2',
      diagnosis: { probableCause: 'o mock do relógio' },
      open: true,
    });
    expect(runErrorOf(run.steps.at(-2)?.error ?? null)?.open).toBe(false);
  });

  it('the same failure twice in a batch with no diagnosis escalates as it is — S-70, S-79', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ conta (12 ms)\n'), fail('✕ conta (87 ms)\n'));
    const runId = await h.run(
      WORK('[a]')
        .replace('      diagnose: { action: diagnose }\n', '')
        .replace('        onExhausted: { goto: diagnose }\n', ''),
    );
    await answerSessions(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('failed');
    expect(run.steps.some((entry) => entry.action === 'diagnose')).toBe(false);
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({
      kind: 'noProgress',
      diagnosis: null,
      open: true,
    });
  });

  it('a refused tool in a batch the session could not finish is permissionDenied — S-74', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('[a]', 'stop'));
    await h.turn(runId, 'S1', {
      structured: { ...NOTE, status: 'blocked' },
      denied: ['file.write'],
    });
    const run = await h.read(runId);

    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({
      kind: 'permissionDenied',
      params: { kind: 'file.write', status: 'blocked' },
    });
  });

  it('the visits of a fix are counted from what the run kept — the same after a restart — S-75', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ um\n'), fail('✕ dois\n'));
    const runId = await h.run(WORK('[a]'));
    await answerSessions(h, runId, 3);
    const before = await h.read(runId);
    const fixes = before.steps.filter((entry) => entry.step === 'fix').map((entry) => entry.visit);

    expect(fixes).toEqual([1, 2]);
  });
});

describe('the error, and what it offers — plan 34, B-14, B-15', () => {
  it('takes maxVisits up to the ceiling, and refuses one past it — S-72', () => {
    const visits = (count: number) =>
      definitionOf(
        steps(
          `  work: { action: verify, command: npm test, workspace: ${WORKSPACE}, maxVisits: ${String(count)} }\n`,
        ),
      ).issues;

    expect(visits(10)).toEqual([]);
    expect(keysOf(visits(11))).toEqual(['workflow.error.aboveCeiling']);
  });

  it('warns of a diagnosis an engine without structured output cannot give — S-81', () => {
    const { definition } = definitionOf(
      steps('  diagnose: { action: diagnose }\n', 'engine: bare'),
    );

    expect(keysOf(validateSemantics(definition, snapshot()).warnings)).toContain(
      'workflow.warning.diagnoseUnavailable',
    );
  });

  it('verificationFailed has the shape of §11.3 — S-73', () => {
    const error = runError(
      { kind: 'verificationFailed', params: { exitCode: '1' }, log: 'check-1-1' },
      {
        available: ['retry', 'retryWithGuidance', 'skipItem', 'stop'],
        allowed: null,
        canResume: false,
      },
    );

    expect(error).toEqual({
      kind: 'verificationFailed',
      messageKey: 'workflow.runError.verificationFailed',
      params: { exitCode: '1' },
      details: null,
      log: 'check-1-1',
      diagnosis: null,
      remediations: ['retryWithGuidance', 'retry', 'skipItem', 'stop'],
      open: true,
    });
  });

  it('drops a suggested remediation the error does not offer — S-80', () => {
    const error = runError(
      {
        kind: 'timeout',
        diagnosis: { ...DIAGNOSIS, confidence: 'low', suggestedRemediation: 'skipItem' },
      },
      { available: ['retry', 'stop'], allowed: null, canResume: false },
    );

    expect(error.diagnosis).toMatchObject({
      suggestedRemediation: null,
      guidance: 'use o relógio falso',
    });
  });

  it('a diagnosis that fails leaves the error without one, the remediations still offered — S-78', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ a\n'), fail('✕ b\n'), fail('✕ c\n'), fail('✕ d\n'));
    const runId = await h.run(WORK('[a]'));
    for (let index = 0; index < 4; index += 1) {
      const run = await h.read(runId);
      await h.turn(runId, String(run.wait?.reference), { structured: NOTE });
    }
    const waiting = await h.read(runId);
    await h.turn(runId, String(waiting.wait?.reference), { structured: { wrong: true } });
    const error = runErrorOf((await h.read(runId)).steps.at(-1)?.error ?? null);

    expect(error).toMatchObject({ kind: 'verificationFailed', diagnosis: null, open: true });
    expect(error?.remediations).toContain('retryWithGuidance');
  });

  it('a diagnosis that cannot open its session goes on without one, saying why — S-81', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ a\n'), fail('✕ b\n'), fail('✕ c\n'), fail('✕ d\n'));
    const runId = await h.run(WORK('[a]'));
    await answerSessions(h, runId, 3);
    h.sessions.failWith = new Error('no slot');
    const waiting = await h.read(runId);
    await h.turn(runId, String(waiting.wait?.reference), { structured: NOTE });
    const error = runErrorOf((await h.read(runId)).steps.at(-1)?.error ?? null);

    expect(error).toMatchObject({
      kind: 'verificationFailed',
      diagnosis: null,
      params: { undiagnosed: 'Error' },
    });
  });

  it('a diagnosis with no session before it to look at goes on without one — S-81', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕\n'));
    const runId = await h.run(
      steps(
        `  each:\n    action: foreach\n    items: [a]\n    steps:\n      check: { action: verify, command: npm test, workspace: ${WORKSPACE}, onError: { goto: diagnose } }\n      diagnose: { action: diagnose }\n`,
      ),
    );
    const error = runErrorOf((await h.read(runId)).steps.at(-1)?.error ?? null);

    expect(error).toMatchObject({ diagnosis: null, params: { undiagnosed: 'noWorkspace' } });
  });

  it('with nothing failed before it, a diagnosis has nothing to say', async () => {
    const h = chainedHarness();
    const runId = await h.run(steps('  diagnose: { action: diagnose }\n'));

    expect((await h.read(runId)).steps[0]?.output).toEqual({ diagnosed: false });
  });
});

/** A run of [items] failed at its first batch, its error open — the fixes used up and diagnosed. */
async function escalated(h: Harness, items = '[a, b]') {
  h.fake.queue.push(fail('✕ 1\n'), fail('✕ 2\n'), fail('✕ 3\n'), fail('✕ 4\n'));
  const runId = await h.run(WORK(items));
  await answerSessions(h, runId, 5);
  const run = await h.read(runId);
  return { runId, run, error: run.steps.at(-1)?.seq as number };
}

const remedy = (
  h: Harness,
  runId: string,
  error: number,
  action: string,
  extra: Record<string, unknown> = {},
) => h.remediations.apply({ runId, userId: 'auth|owner', error, action, from: 'web', ...extra });

describe('the remediations of the chained work — plan 34, B-16', () => {
  it('retryWithGuidance opens one more fix with the text in it — S-82', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    h.fake.queue.push({ exitCode: 0 }, { exitCode: 0 });
    await remedy(h, runId, error, 'retryWithGuidance', { text: 'use WebP' });
    await settle();
    const resumed = await h.read(runId);

    expect(resumed.status).toBe('waiting');
    expect(h.sessions.prompts.at(-1)?.text).toContain('use WebP');
    expect(resumed.limits['visits']).toEqual({ fix: 4, check: 5 });
    expect(h.desk.superseded.map((entry) => entry.reason)).toContain('remedied');
    await answerSessions(h, runId);
    expect((await h.read(runId)).status).toBe('succeeded');
  });

  it('retryWithGuidance without a text is refused — S-83', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);

    await expect(remedy(h, runId, error, 'retryWithGuidance', { text: '  ' })).rejects.toThrow(
      WorkflowInputsInvalidError,
    );
  });

  it('skipItem skips the batch and the loop goes on to the next — S-84', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    h.fake.queue.push({ exitCode: 0 });
    await remedy(h, runId, error, 'skipItem');
    await settle();
    await answerSessions(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => item.status)).toEqual(['skipped', 'done']);
  });

  it('resumeFrom goes on from a step and a batch, and refuses one the version lacks — S-85, S-86', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    h.fake.queue.push({ exitCode: 0 }, { exitCode: 0 });
    await expect(remedy(h, runId, error, 'resumeFrom', { step: 'nope' })).rejects.toThrow(
      WorkflowStepNotFoundError,
    );
    await expect(remedy(h, runId, error, 'resumeFrom', { step: 'check', item: 7 })).rejects.toThrow(
      WorkflowItemNotFoundError,
    );
    await remedy(h, runId, error, 'resumeFrom', { step: 'check', item: 0 });
    await settle();
    await answerSessions(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => item.status)).toEqual(['done', 'done']);
  });

  it('grantRuleAndRetry grants the rule, then the step runs again — S-87', async () => {
    const h = chainedHarness();
    h.rules.verdicts.set('npm test', { outcome: 'deny', ruleId: 'd1', uncovered: [] });
    const runId = await h.run(GRANT);
    const run = await h.read(runId);
    const seq = run.steps.at(-1)?.seq as number;
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)?.kind).toBe('permissionDenied');

    h.rules.verdicts.delete('npm test');
    await remedy(h, runId, seq, 'grantRuleAndRetry', {
      rule: { pattern: 'shell(npm test)', scope: 'project' },
    });
    await settle();

    expect(h.rules.rules).toEqual([
      { userId: 'auth|owner', pattern: 'shell(npm test)', scope: 'project', folder: WORKSPACE },
    ]);
    expect((await h.read(runId)).status).toBe('succeeded');
    await expect(remedy(h, runId, seq, 'grantRuleAndRetry')).rejects.toThrow(
      WorkflowRemediationStaleError,
    );
  });

  it('grantRuleAndRetry without the rule is refused', async () => {
    const h = chainedHarness();
    h.rules.verdicts.set('npm test', { outcome: 'deny', ruleId: 'd1', uncovered: [] });
    const runId = await h.run(GRANT);
    const seq = (await h.read(runId)).steps.at(-1)?.seq as number;

    await expect(remedy(h, runId, seq, 'grantRuleAndRetry')).rejects.toThrow(
      WorkflowInputsInvalidError,
    );
  });

  it('takeOver pauses the run with the batch blocked; handback verifies and goes on — S-88', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    await remedy(h, runId, error, 'takeOver');
    const taken = await h.read(runId);
    expect(taken.status).toBe('paused');
    expect(taken.items[0]?.status).toBe('blocked');

    h.fake.queue.push({ exitCode: 0 }, { exitCode: 0 });
    await h.items.apply({ runId, userId: 'auth|owner', from: 'web' }, 0, 'handback');
    await settle();
    await answerSessions(h, runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => [item.status, item.attempts])).toEqual([
      ['done', 3],
      ['done', 0],
    ]);
  });

  it('handback with a failing verification goes back to the fix of the batch — S-89', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    await remedy(h, runId, error, 'takeOver');
    h.fake.queue.push(fail('✕ ainda\n'));
    await h.items.apply({ runId, userId: 'auth|owner', from: 'web' }, 0, 'handback');
    await settle();
    const run = await h.read(runId);

    // The verification ran again, without counting a fix; its fixes used up, the diagnosis again.
    expect(run.steps.slice(-2).map((entry) => entry.step)).toEqual(['check', 'diagnose']);
    expect(run.items[0]?.attempts).toBe(3);
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)?.open).toBe(true);
  });

  it('editAndResume goes on in a newer version from the step chosen — S-90', async () => {
    const h = chainedHarness();
    const { runId, run, error } = await escalated(h, '[a]');
    const text = WORK('[a]').replace('npm test', 'npm run check');
    await h.definitions.save(run.workflowId as string, WORKFLOW_OWNER, text, null);
    h.fake.queue.push({ exitCode: 0 });
    await remedy(h, runId, error, 'editAndResume', { version: 2, step: 'check', item: 0 });
    await settle();
    const after = await h.read(runId);

    expect(after.version).toBe(2);
    expect(h.fake.asked.at(-1)?.command).toBe('npm run check');
    expect(after.status).toBe('succeeded');
    expect(h.trail.find((entry) => entry.kind === 'workflow.remediated')?.details).toMatchObject({
      action: 'editAndResume',
      fromVersion: 1,
      toVersion: 2,
    });
    await expect(
      remedy(h, runId, error, 'editAndResume', { version: 1, step: 'check' }),
    ).rejects.toThrow(WorkflowRemediationStaleError);
  });

  it('the same remediation twice: the second finds the error closed — S-91, S-92', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    const [first, second] = await Promise.allSettled([
      remedy(h, runId, error, 'skipItem'),
      remedy(h, runId, error, 'skipItem'),
    ]);

    expect([first.status, second.status].sort()).toEqual(['fulfilled', 'rejected']);
    expect((second.status === 'rejected' ? second : first) as PromiseRejectedResult).toMatchObject({
      reason: expect.any(WorkflowRemediationStaleError),
    });
  });

  it('a remediation the error does not offer is refused — S-93', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);

    await expect(remedy(h, runId, error, 'raiseLimitAndContinue')).rejects.toThrow(
      WorkflowRemediationStaleError,
    );
  });
});

describe('the controls of a batch — plan 34, B-17', () => {
  const caller = (runId: string) => ({ runId, userId: 'auth|owner', from: 'web' as const });

  it('skips a batch that has not started; one that runs asks for an abort first — S-94', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('[a, b]'));
    const skipped = await h.items.apply(caller(runId), 1, 'skip');
    expect(skipped.applied).toBe(true);
    expect((await h.items.apply(caller(runId), 1, 'skip')).applied).toBe(false);
    await expect(h.items.apply(caller(runId), 0, 'skip')).rejects.toThrow(
      WorkflowItemStateConflictError,
    );

    h.fake.queue.push({ exitCode: 0 });
    await answerSessions(h, runId);
    const run = await h.read(runId);
    expect(run.status).toBe('succeeded');
    expect(run.items.map((item) => item.status)).toEqual(['done', 'skipped']);
  });

  it('repeats a done batch only with the run stopped, and runs it again — S-95', async () => {
    const h = chainedHarness();
    h.fake.queue.push({ exitCode: 0 });
    const runId = await h.run(WORK('[a, b]'));
    await answerSessions(h, runId, 1);
    await expect(h.items.apply(caller(runId), 0, 'retry')).rejects.toThrow(
      WorkflowItemStateConflictError,
    );
    await h.controls.apply(caller(runId), 'pause');
    await answerSessions(h, runId, 1);
    expect((await h.read(runId)).status).toBe('paused');

    await h.items.apply(caller(runId), 0, 'retry');
    expect((await h.items.apply(caller(runId), 0, 'retry')).applied).toBe(false);
    expect((await h.read(runId)).items[0]?.status).toBe('pending');
  });

  it('guidance for the next batch goes into its first prompt, once — S-97', async () => {
    const h = chainedHarness();
    h.fake.queue.push({ exitCode: 0 }, { exitCode: 0 });
    const runId = await h.run(
      WORK('[a, b, c]').replace(
        'implemente {{ batch }}',
        'implemente {{ batch }} {{ remediation.guidance | default(\\"\\") }}',
      ),
    );
    await h.controls.guide(caller(runId), 'cuidado com o cache', 'nextItem');
    await answerSessions(h, runId);
    const implemented = h.sessions.prompts.filter((prompt) => prompt.text.startsWith('implemente'));

    expect(implemented.map((prompt) => prompt.text.includes('cuidado com o cache'))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('a batch that does not exist is 404 — S-98', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('[a]'));

    await expect(h.items.apply(caller(runId), 9, 'skip')).rejects.toThrow(
      WorkflowItemNotFoundError,
    );
  });

  it('each control is an entry of the run and of the trail, and twice is one effect — S-99, S-100', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('[a, b]'));
    await h.items.apply(caller(runId), 1, 'skip');
    await h.items.apply(caller(runId), 1, 'skip');
    const run = await h.read(runId);

    expect(run.remediations.map((entry) => [entry.action, entry.by, entry.from])).toEqual([
      ['item.skip', 'auth|owner', 'web'],
    ]);
    expect(h.trail.filter((entry) => entry.kind === 'workflow.controlled')).toHaveLength(1);
  });

  it('takeover of a batch with an open error is its remediation; a hand back with nothing taken is refused', async () => {
    const h = chainedHarness();
    const { runId } = await escalated(h);
    await expect(h.items.apply(caller(runId), 0, 'handback')).rejects.toThrow(
      WorkflowItemStateConflictError,
    );
    await h.items.apply(caller(runId), 0, 'takeover');

    expect((await h.read(runId)).status).toBe('paused');
    expect((await h.items.apply(caller(runId), 0, 'takeover')).applied).toBe(false);
  });
});

describe('the decision of an escalated error — plan 34, B-18', () => {
  it('shows the log of the verification and the session as evidence — S-104', async () => {
    const h = chainedHarness();
    await escalated(h);
    const decision = h.desk.opened.at(-1);

    expect(decision?.evidence).toEqual([
      { kind: 'verification', ref: 'check-1-4' },
      { kind: 'session', ref: expect.stringMatching(/^S/) },
    ]);
  });

  it('names what each option sets in motion by a key, and shows the diff of a batch that committed — S-193, S-194', async () => {
    const h = chainedHarness();
    await escalated(h);
    const decision = h.desk.opened.at(-1);
    const options = (decision?.questions[0] as { options: Record<string, unknown>[] }).options;

    expect(options.map((option) => option['consequenceKey'])).toEqual(
      options.map((option) => `workflow.consequence.${String(option['id'])}`),
    );
    expect(options.every((option) => option['consequence'] === option['consequenceKey'])).toBe(
      true,
    );

    // The same error, on a batch whose commit is still there.
    const opened: WorkflowDecisionRequest[] = [];
    const desk = {
      open: (request: WorkflowDecisionRequest) => {
        opened.push(request);
        return Promise.resolve('d-1');
      },
    };
    const definition = definitionOf(WORK('[a]')).definition;
    const error = runError(
      { kind: 'timeout' },
      { available: ['retry', 'skipItem', 'stop'], allowed: null, canResume: false },
    );
    const run = {
      id: 'run-1',
      userId: 'auth|owner',
      workflowName: 'w',
      steps: [
        aStep(1, { step: 'each', action: 'foreach', status: 'running' }),
        aStep(2, { step: 'implement', status: 'failed', error: { ...error } }),
      ],
      items: [
        {
          loopSeq: 1,
          index: 0,
          label: 'a',
          status: 'blocked',
          startedAt: WORKFLOW_NOW,
          commit: { sha: 'abc1234' },
        },
      ],
    } as unknown as StoredRun;
    await new RunEscalations(desk as unknown as DecisionDesk).open(
      run,
      definition,
      run.steps[1] as RunStepRecord,
    );

    expect(opened.at(-1)?.evidence).toEqual([{ kind: 'diff', ref: '0' }]);
  });

  it('a remediation applied from the panel withdraws it — S-102', async () => {
    const h = chainedHarness();
    const { runId, error } = await escalated(h);
    await remedy(h, runId, error, 'stop');

    expect(h.desk.superseded).toEqual([{ decisionId: expect.any(String), reason: 'remedied' }]);
  });
});
