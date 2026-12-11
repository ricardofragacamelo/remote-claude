import { describe, expect, it } from 'vitest';

import { PROFILE_FROM, WorkflowBootRecovery } from '@application/workflow';
import { AUTONOMY_CHOICES, autonomyOf, decides, profileTable, runErrorOf } from '@domain/workflow';
import type { AutonomyLine } from '@domain/workflow';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import {
  answerSessions,
  DIAGNOSIS,
  fail,
  NOTE,
  WORK,
  WORKSPACE,
} from '../../../support/workflow/chained-flows';
import { settle } from '../../../support/workflow/engine-harness';
import { steps } from '../../../support/workflow/actions-harness';

const LINES = Object.keys(AUTONOMY_CHOICES) as AutonomyLine[];

/** Who decides each line, in the order of the table — what a run reads (D-21). */
const row = (raw: unknown) => LINES.map((line) => decides(autonomyOf(raw), line));

describe('the profiles of autonomy — plan 34, B-22', () => {
  it('reads the table of §9.7 line by line, the responder’s and the reviewer’s lines the person’s for now — S-131', () => {
    // planner, questions, plans, needsDecision, verification, toolPermission, restart, budget
    expect(row('supervised')).toEqual([
      'human',
      'human',
      'human',
      'human',
      'human',
      'human',
      'human',
      'human',
    ]);
    expect(row(undefined)).toEqual([
      'human',
      'human',
      'human',
      'humanNonBlocking',
      'fix',
      'human',
      'human',
      'human',
    ]);
    expect(row('autonomous')).toEqual([
      'human',
      'human',
      'human',
      'human',
      'fixAndRetry',
      'human',
      'once',
      'human',
    ]);
    // The choice is kept for plan 35 to turn on.
    expect(profileTable('autonomous').lines.questions).toBe('responder');
  });

  it('writes over one line and keeps the rest of the profile — S-137', () => {
    const table = autonomyOf({ profile: 'autonomous', verification: 'human', plans: 'human' });

    expect(table.overridden).toEqual(['plans', 'verification']);
    expect(decides(table, 'verification')).toBe('human');
    expect(decides(table, 'restart')).toBe('once');
    expect(autonomyOf({ verification: 'fixAndRetry' }).profile).toBe('balanced');
    expect(autonomyOf({ profile: 'nope', restart: 'sometimes' })).toEqual(profileTable('balanced'));
    expect(autonomyOf(42)).toEqual(profileTable('balanced'));
  });

  it('refuses a line it does not know, and one no workflow writes over — S-138', async () => {
    const h = chainedHarness();
    const check = (autonomy: string) =>
      h.validator.check(
        steps('  tell: { action: notify, message: oi }\n', `autonomy: ${autonomy}`),
        'auth|owner',
      );

    expect((await check('{ profile: balanced, plans: human }')).valid).toBe(true);
    expect((await check('{ profile: balanced, coffee: human }')).valid).toBe(false);
    expect((await check('{ profile: balanced, budget: agent }')).valid).toBe(false);
    expect((await check('{ profile: reckless }')).valid).toBe(false);
  });
});

describe('what the profile decides in a run — plan 34, B-22', () => {
  const head = (autonomy: string) => `autonomy: ${autonomy}`;

  it('supervised asks the person at once when the verification fails, with no fix — S-132', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ um\n'));
    const runId = await h.run(WORK('[a]', 'escalate', head('supervised')));
    await answerSessions(h, runId, 1);
    const run = await h.read(runId);

    expect(run.steps.map((entry) => entry.step)).toEqual(['each', 'implement', 'check']);
    expect(runErrorOf(run.steps.at(-1)?.error ?? null)).toMatchObject({
      kind: 'verificationFailed',
      open: true,
    });
    expect(h.desk.opened.at(-1)).toMatchObject({ escalation: true });
  });

  it('autonomous tries once more with a trusted diagnosis, then asks the person — S-133', async () => {
    const h = chainedHarness();
    h.fake.queue.push(
      ...['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => fail(`✕ ${n}\n`)),
    );
    const runId = await h.run(WORK('[a]', 'escalate', head('autonomous')));
    await answerSessions(h, runId, 5);
    await settle();
    const tried = await h.read(runId);

    expect(tried.remediations).toEqual([
      expect.objectContaining({
        action: 'retryWithGuidance',
        from: PROFILE_FROM,
        text: DIAGNOSIS.guidance,
      }),
    ]);
    expect(h.desk.opened.filter((decision) => decision.escalation === true)).toEqual([]);
    expect(h.trail.find((entry) => entry.kind === 'workflow.remediated')?.details).toMatchObject({
      from: PROFILE_FROM,
    });

    await answerSessions(h, runId);
    await settle();
    const asked = await h.read(runId);
    expect(asked.status).toBe('failed');
    expect(asked.remediations).toHaveLength(1);
    expect(h.desk.opened.filter((decision) => decision.escalation === true)).toHaveLength(1);
  });

  it('autonomous does nothing by itself with a diagnosis it does not trust — S-134', async () => {
    const h = chainedHarness();
    h.fake.queue.push(fail('✕ 1\n'), fail('✕ 2\n'), fail('✕ 3\n'), fail('✕ 4\n'));
    const runId = await h.run(WORK('[a]', 'escalate', head('autonomous')));
    await answerSessions(h, runId, 5, { ...DIAGNOSIS, confidence: 'medium' });
    await settle();
    const run = await h.read(runId);

    expect(run.remediations).toEqual([]);
    expect(h.desk.opened.filter((decision) => decision.escalation === true)).toHaveLength(1);
  });

  it('autonomous goes on by itself after a restart, once; the second restart waits — S-135', async () => {
    const h = chainedHarness();
    const recovery = new WorkflowBootRecovery(h.runs, h.executor, h.clock);
    const runId = await h.run(
      steps(
        `  work:\n    action: session.start\n    workspace: ${WORKSPACE}\n    prompt: faça\n    permissions: rules-then-human\n`,
        head('autonomous'),
      ),
    );
    await recovery.recover();
    await settle();
    const resumed = await h.read(runId);
    expect(resumed.status).toBe('waiting');
    expect(resumed.remediations).toEqual([expect.objectContaining({ from: PROFILE_FROM })]);

    await recovery.recover();
    await settle();
    const stuck = await h.read(runId);
    expect(stuck.status).toBe('interrupted');
    expect(stuck.remediations).toHaveLength(1);
  });

  it('balanced waits for the person after a restart', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      steps(
        `  work:\n    action: session.start\n    workspace: ${WORKSPACE}\n    prompt: faça\n    permissions: rules-then-human\n`,
      ),
    );
    await new WorkflowBootRecovery(h.runs, h.executor, h.clock).recover();
    await settle();

    expect((await h.read(runId)).status).toBe('interrupted');
  });

  it('a tool outside the rules is the person’s in every profile — S-136', async () => {
    const h = chainedHarness();
    const runId = await h.run(WORK('[a]', 'escalate', head('autonomous')));
    await h.turn(runId, 'S1', { structured: NOTE });

    expect(h.sessions.opened[0]?.permissions).toBe('rules-then-human');
    for (const profile of ['supervised', 'balanced', 'autonomous'] as const) {
      expect(decides(profileTable(profile), 'toolPermission')).toBe('human');
      expect(decides(profileTable(profile), 'budget')).toBe('human');
      expect(decides(profileTable(profile), 'planner')).toBe('human');
    }
  });
});
