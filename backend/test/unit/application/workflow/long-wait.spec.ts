import { describe, expect, it } from 'vitest';

import { WorkflowBootRecovery, WorkflowSessionGoneError } from '@application/workflow';
import { answerPrompt, parkedQuestions } from '@application/workflow';
import type { PendingInteraction } from '@application/workflow';
import { runErrorOf, validateSemantics } from '@domain/workflow';
import { steps } from '../../../support/workflow/actions-harness';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import { WORKSPACE } from '../../../support/workflow/chained-flows';
import { settle } from '../../../support/workflow/engine-harness';
import { definitionOf, keysOf, snapshot } from '../../../support/workflow/workflows';

type Harness = ReturnType<typeof chainedHarness>;

const HOLD = 600_000;

const session = (name: string, prompt: string, extra = '', indent = '  ') =>
  [
    `${indent}${name}:`,
    `${indent}  action: session.start`,
    `${indent}  workspace: ${WORKSPACE}`,
    `${indent}  prompt: "${prompt}"`,
    `${indent}  permissions: rules-then-human`,
    ...(extra === '' ? [] : [`${indent}  ${extra}`]),
    '',
  ].join('\n');

const QUESTION: PendingInteraction = {
  requestId: 'req-1',
  kind: 'question',
  questions: [{ prompt: 'Qual banco?', multiSelect: false, options: ['pg', 'sqlite'] }],
};
const PLAN: PendingInteraction = { requestId: 'req-2', kind: 'plan', plan: '# Plano\n1. fazer' };
const WRITE: PendingInteraction = {
  requestId: 'req-3',
  kind: 'permission',
  permission: { kind: 'file.write', subject: 'notas.txt', pattern: 'file.write(notas.txt)' },
};

/** The run waits on the decision its parked session left: answered with [answers]. */
async function answer(
  h: Harness,
  runId: string,
  answers: { questionId: string; selected: string[]; text?: string }[],
  status = 'answered',
) {
  const decisionId = h.desk.opened.at(-1) === undefined ? '' : lastDecision(h, runId);
  await h.executor.wake(runId, {
    kind: 'decision',
    reference: decisionId,
    data: { status, answers, by: 'auth|owner', from: 'mobile' },
  });
  await settle();
}

function lastDecision(h: Harness, runId: string): string {
  const opened = h.desk.opened.at(-1);
  return `D-${runId}-${String(opened?.seq)}-${String(opened?.attempt)}`;
}

describe('the short wait — plan 34, B-23, B-24', () => {
  it('an answer before holdFor reaches the live session, which never parks — S-144', async () => {
    const h = chainedHarness();
    const runId = await h.run(steps(session('work', 'faça')));
    await h.parking.asked(runId, 'S1', QUESTION);
    h.parking.settled(QUESTION.requestId);
    await h.scheduler.advance(HOLD);

    expect(h.sessions.closed).toEqual([]);
    expect((await h.read(runId)).wait).toMatchObject({ kind: 'turn', reference: 'S1' });
    expect(h.parking.size).toBe(0);
  });

  it('holdFor runs out: the session is closed, its slot freed, the question a decision — S-145', async () => {
    const h = chainedHarness();
    const runId = await h.run(steps(session('work', 'faça')));
    await h.parking.asked(runId, 'S1', QUESTION);
    await h.scheduler.advance(HOLD - 1);
    expect(h.sessions.closed).toEqual([]);
    await h.scheduler.advance(1);
    const run = await h.read(runId);

    expect(h.sessions.interrupted).toEqual(['S1']);
    expect(h.sessions.closed).toEqual(['S1']);
    expect(h.sessions.live.size).toBe(0);
    expect(run.wait).toMatchObject({ kind: 'decision', until: null });
    expect(run.steps[0]?.output?.['parked']).toMatchObject({
      interaction: QUESTION,
      session: { id: 'S1', conversation: { id: 'conv-1' } },
    });
    expect(h.desk.opened.at(-1)).toMatchObject({
      titleKey: 'workflow.decision.parkedTitle',
      blocks: 'run',
      questions: [
        {
          id: 'q1',
          prompt: 'Qual banco?',
          kind: 'single',
          options: [
            { id: 'o1', label: 'pg' },
            { id: 'o2', label: 'sqlite' },
          ],
        },
      ],
    });
  });

  it('a step holds as long as its holdFor says — S-142', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      steps(session('work', 'faça', 'holdFor: 1h'), 'limits: { timeout: 2h }'),
    );
    await h.parking.asked(runId, 'S1', QUESTION);
    await h.scheduler.advance(HOLD);
    expect(h.sessions.closed).toEqual([]);
    await h.scheduler.advance(3_600_000 - HOLD);
    expect(h.sessions.closed).toEqual(['S1']);

    const valid = (holdFor: string) =>
      keysOf(definitionOf(steps(session('w', 'x', `holdFor: ${holdFor}`))).issues);
    expect(valid('1h')).toEqual([]);
    expect(valid('61m')).toEqual(['workflow.error.aboveCeiling']);
  });

  it('a question of a session the run does not wait for is not held', async () => {
    const h = chainedHarness();
    const runId = await h.run(steps(session('work', 'faça')));
    await h.parking.asked(runId, 'S9', QUESTION);

    expect(h.parking.size).toBe(0);
  });

  it('an answer that beat the timer in the run’s line parks nothing — S-146', async () => {
    const h = chainedHarness();
    const runId = await h.run(steps(session('work', 'faça')));
    await h.parking.asked(runId, 'S1', QUESTION);
    const parked = h.executor.park(runId, 'S1', QUESTION, () => false);

    expect(await parked).toBe(false);
    expect(h.sessions.closed).toEqual([]);
  });
});

describe('reopening a parked conversation — plan 34, B-24', () => {
  async function parked(h: Harness, interaction: PendingInteraction, extra = '') {
    const runId = await h.run(steps(session('work', 'faça', extra)));
    await h.parking.asked(runId, 'S1', interaction);
    await h.scheduler.advance(HOLD);
    return runId;
  }

  it('the answer to a question reopens the conversation with it, and the step goes on — S-147', async () => {
    const h = chainedHarness();
    const runId = await parked(h, QUESTION);
    await answer(h, runId, [{ questionId: 'q1', selected: ['o2'] }]);
    const run = await h.read(runId);

    expect(h.sessions.opened.at(-1)?.resume).toEqual({ engine: 'claude', id: 'conv-1' });
    expect(h.sessions.prompts.at(-1)).toEqual({
      sessionId: 'S2',
      text: 'The answer to your question «Qual banco?»: «sqlite».\nContinue.',
    });
    expect(run.wait).toMatchObject({ kind: 'turn', reference: 'S2' });
    await h.turn(runId, 'S2', { structured: null });
    expect((await h.read(runId)).status).toBe('succeeded');
  });

  it('a plan approved, and one rejected with why — S-148', async () => {
    const approved = chainedHarness();
    const yes = await parked(approved, PLAN);
    expect(approved.desk.opened.at(-1)?.context).toBe('# Plano\n1. fazer');
    await answer(approved, yes, [{ questionId: 'plan', selected: ['approve'] }]);
    expect(approved.sessions.prompts.at(-1)?.text).toBe('Your plan was approved. Continue.');

    const rejected = chainedHarness();
    const no = await parked(rejected, PLAN);
    await answer(rejected, no, [{ questionId: 'plan', selected: ['reject'], text: 'sem testes' }]);
    expect(rejected.sessions.prompts.at(-1)?.text).toBe(
      'Your plan was rejected: «sem testes». Revise it and present it again.',
    );
  });

  it('a call approved grants the reopened session its rule, in the name of who answered — S-149', async () => {
    const h = chainedHarness();
    const runId = await parked(h, WRITE);
    await answer(h, runId, [{ questionId: 'permission', selected: ['approve'] }]);

    expect(h.sessions.allowed).toEqual([
      { sessionId: 'S2', pattern: 'file.write(notas.txt)', requestId: 'req-3' },
    ]);
    expect(h.sessions.prompts.at(-1)?.text).toBe(
      'Your request to use file.write «notas.txt» was approved. Continue.',
    );

    const refused = chainedHarness();
    const no = await parked(refused, WRITE);
    await answer(refused, no, [{ questionId: 'permission', selected: ['reject'] }]);
    expect(refused.sessions.allowed).toEqual([]);
    expect(refused.sessions.prompts.at(-1)?.text).toContain('was refused');
  });

  it('a restart keeps the parked wait, and the answer that comes later reopens — S-150', async () => {
    const h = chainedHarness();
    const runId = await parked(h, QUESTION);
    await new WorkflowBootRecovery(h.runs, h.executor, h.clock).recover();
    expect((await h.read(runId)).status).toBe('waiting');
    await answer(h, runId, [{ questionId: 'q1', selected: ['o1'] }]);

    expect((await h.read(runId)).wait).toMatchObject({ kind: 'turn', reference: 'S2' });
  });

  it('an engine that cannot reopen runs the step again in a new session, the answer in its prompt — S-151', async () => {
    const h = chainedHarness();
    h.sessions.resumable = false;
    const runId = await parked(h, QUESTION);
    await answer(h, runId, [{ questionId: 'q1', selected: ['o1'] }]);

    expect(h.sessions.opened.at(-1)?.resume).toBeNull();
    expect(h.sessions.prompts.at(-1)?.text).toBe(
      'faça\n\nWhile you waited, a person answered:\nThe answer to your question «Qual banco?»: «pg».\nContinue.',
    );
  });

  it('the same answer twice reopens once — S-152', async () => {
    const h = chainedHarness();
    const runId = await parked(h, QUESTION);
    await answer(h, runId, [{ questionId: 'q1', selected: ['o1'] }]);
    await answer(h, runId, [{ questionId: 'q1', selected: ['o1'] }]);

    expect(h.sessions.opened).toHaveLength(2);
  });

  it('a conversation that is gone fails the step, for the batch again or a stop — S-159', async () => {
    const h = chainedHarness();
    const runId = await parked(h, QUESTION);
    h.sessions.failWith = new WorkflowSessionGoneError();
    await answer(h, runId, [{ questionId: 'q1', selected: ['o1'] }]);
    const error = runErrorOf((await h.read(runId)).steps[0]?.error ?? null);

    expect(error).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'conversationGone' },
      open: true,
    });
    expect(error?.remediations).toEqual(expect.arrayContaining(['retry', 'stop']));
  });

  it('a decision withdrawn fails the step; stopping the run discards the wait — S-161', async () => {
    const h = chainedHarness();
    const runId = await parked(h, QUESTION);
    await h.controls.apply({ runId, userId: 'auth|owner', from: 'web' }, 'stop');
    const stopped = await h.read(runId);
    expect(stopped.status).toBe('stopped');
    expect(stopped.wait).toBeNull();

    const other = chainedHarness();
    const withdrawn = await parked(other, QUESTION);
    await answer(other, withdrawn, [], 'superseded');
    expect(runErrorOf((await other.read(withdrawn)).steps[0]?.error ?? null)).toMatchObject({
      params: { cause: 'parkedUnanswered' },
    });
  });
});

describe('batches that do not wait for a parked one — plan 34, B-25', () => {
  const foreach = (items: string) =>
    steps(
      `  each:\n    action: foreach\n    items: ${items}\n    steps:\n` +
        session('work', 'faça {{ item.label }}', '', '      '),
    );

  it('with no dependsOn the next batch waits for the parked one, and so does the run — S-154', async () => {
    const h = chainedHarness();
    const runId = await h.run(foreach('[a, b]'));
    await h.parking.asked(runId, 'S1', QUESTION);
    await h.scheduler.advance(HOLD);
    const run = await h.read(runId);

    expect(run.status).toBe('waiting');
    expect(run.wait?.kind).toBe('decision');
    expect(run.items.map((item) => item.status)).toEqual(['blocked', 'pending']);
    expect(h.desk.opened.at(-1)?.blocks).toBe('item');
  });

  it('a batch that does not wait for the parked one starts; the parked one goes on after it — S-153', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      foreach('[{ label: a }, { label: b, dependsOn: [] }, { label: c, dependsOn: [a] }]'),
    );
    await h.parking.asked(runId, 'S1', QUESTION);
    await h.scheduler.advance(HOLD);
    const moving = await h.read(runId);
    expect(moving.items.map((item) => item.status)).toEqual(['blocked', 'running', 'pending']);
    expect(moving.wait).toMatchObject({ kind: 'turn', reference: 'S2' });

    // The answer comes while b runs: kept, and a goes on once b ends — then c.
    const decisionId = moving.decisions.at(-1)?.decisionId as string;
    const data = {
      status: 'answered',
      answers: [{ questionId: 'q1', selected: ['o1'] }],
      by: 'auth|owner',
      from: 'web',
    };
    expect(await h.executor.wake(runId, { kind: 'decision', reference: decisionId, data })).toBe(
      false,
    );
    expect(await h.executor.answerParked(runId, decisionId, data)).toBe(true);
    await h.turn(runId, 'S2', { structured: null });
    const resumed = await h.read(runId);
    expect(resumed.items.map((item) => item.status)).toEqual(['running', 'done', 'pending']);
    expect(h.sessions.prompts.at(-1)?.text).toContain('«pg»');

    await h.turn(runId, 'S3', { structured: null });
    await h.turn(runId, 'S4', { structured: null });
    const done = await h.read(runId);
    expect(done.status).toBe('succeeded');
    expect(done.items.map((item) => item.status)).toEqual(['done', 'done', 'done']);
  });

  it('all the rest waiting for the parked one: the run waits, and goes on when it is answered — S-158', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      foreach(
        '[{ label: a, dependsOn: [] }, { label: b, dependsOn: [] }, { label: c, dependsOn: [b] }]',
      ),
    );
    await h.turn(runId, 'S1', { structured: null });
    await h.parking.asked(runId, 'S2', QUESTION);
    await h.scheduler.advance(HOLD);
    expect((await h.read(runId)).wait?.kind).toBe('decision');
    expect((await h.read(runId)).items.map((item) => item.status)).toEqual([
      'done',
      'blocked',
      'pending',
    ]);

    await answer(h, runId, [{ questionId: 'q1', selected: ['o1'] }]);
    await h.turn(runId, 'S3', { structured: null });
    await h.turn(runId, 'S4', { structured: null });
    expect((await h.read(runId)).status).toBe('succeeded');
  });

  it('a note that asks a person parks its batch; balanced goes on with the next that does not wait — S-157', async () => {
    const asking = {
      status: 'blocked',
      summary: 's',
      filesChanged: [],
      decisionsTaken: [],
      remaining: [],
      openIssues: [],
      needsDecision: [
        {
          question: 'Comprimir no cliente?',
          options: [{ label: 'sim' }, { label: 'não' }],
          recommended: 'sim',
          why: 'menos banda',
        },
      ],
    };
    const noted = (head = '') =>
      steps(
        `  each:\n    action: foreach\n    items: [{ label: a }, { label: b, dependsOn: [] }]\n    steps:\n` +
          session('work', 'faça', 'output: handoff', '      '),
        head,
      );
    const h = chainedHarness();
    const runId = await h.run(noted());
    await h.turn(runId, 'S1', { structured: asking });
    const run = await h.read(runId);

    expect(h.sessions.interrupted).toEqual([]);
    expect(h.sessions.closed).toContain('S1');
    expect(run.items.map((item) => item.status)).toEqual(['blocked', 'running']);
    expect(h.desk.opened.at(-1)).toMatchObject({
      blocks: 'item',
      questions: [
        { prompt: 'Comprimir no cliente?', recommendation: { option: 'o1', why: 'menos banda' } },
      ],
    });

    const held = chainedHarness();
    const supervised = await held.run(noted('autonomy: supervised'));
    await held.turn(supervised, 'S1', { structured: asking });
    const waiting = await held.read(supervised);
    expect(waiting.items.map((item) => item.status)).toEqual(['blocked', 'pending']);
    expect(held.desk.opened.at(-1)?.blocks).toBe('run');
  });

  it('skipping a batch skips the ones that declared they wait for it, and only them — S-84', async () => {
    const h = chainedHarness();
    const runId = await h.run(
      foreach('[{ label: a }, { label: b }, { label: c, dependsOn: [b] }, { label: d }]'),
    );
    await h.items.apply({ runId, userId: 'auth|owner', from: 'web' }, 1, 'skip');

    expect((await h.read(runId)).items.map((item) => item.status)).toEqual([
      'running',
      'skipped',
      'skipped',
      'pending',
    ]);
  });

  it('refuses a dependsOn on a batch it does not have, or in a cycle — S-156', () => {
    const issues = (items: string) =>
      keysOf(validateSemantics(definitionOf(foreach(items)).definition, snapshot()).errors);

    expect(issues('[{ label: a, dependsOn: [z] }]')).toEqual([
      'workflow.error.itemDependencyUnknown',
    ]);
    expect(issues('[{ label: a, dependsOn: [b] }, { label: b, dependsOn: [a] }]')).toEqual([
      'workflow.error.itemDependencyCycle',
    ]);
    expect(issues('[{ label: a }, { label: b, dependsOn: [1] }]')).toEqual([]);
  });
});

describe('what a parked conversation is told, at its edges — plan 34, D-01', () => {
  const fact = (answers: unknown[]) => ({
    kind: 'decision' as const,
    reference: 'd',
    data: { answers },
  });

  it('says each answer of a question in its options’ words, the free text too, and nothing when none', () => {
    const asked: PendingInteraction = {
      requestId: 'r',
      kind: 'question',
      questions: [
        { prompt: 'A?', multiSelect: true, options: ['x', 'y'], recommended: 'nope' },
        { prompt: 'B?', multiSelect: false, options: ['z'], recommended: 'z', why: null },
      ],
    };
    expect(parkedQuestions(asked)).toMatchObject([
      { kind: 'multi' },
      { kind: 'single', recommendation: { option: 'o1' } },
    ]);
    expect(parkedQuestions(asked)[1]).not.toHaveProperty('recommendation.why');
    expect(
      answerPrompt(asked, fact([{ questionId: 'q1', selected: ['o1', 'o9'], text: 'outro' }])).text,
    ).toBe(
      'The answer to your question «A?»: «x, o9, outro».\nThe answer to your question «B?»: «».\nContinue.',
    );
    expect(answerPrompt({ requestId: 'r', kind: 'question' }, fact([])).text).toBe('\nContinue.');
    expect(parkedQuestions({ requestId: 'r', kind: 'question' })).toEqual([]);
  });

  it('a call it cannot name is a tool, and a plan answered with nothing is rejected with nothing', () => {
    expect(answerPrompt({ requestId: 'r', kind: 'permission' }, fact([])).text).toBe(
      'Your request to use tool was refused. Continue without it.',
    );
    expect(answerPrompt(PLAN, { kind: 'decision', reference: 'd', data: {} }).text).toBe(
      'Your plan was rejected: «». Revise it and present it again.',
    );
    expect(parkedQuestions(PLAN)).toMatchObject([
      { id: 'plan', options: [{ id: 'approve' }, { id: 'reject', needsText: true }] },
    ]);
  });
});
