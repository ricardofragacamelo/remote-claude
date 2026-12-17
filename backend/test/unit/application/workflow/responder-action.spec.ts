import { beforeEach, describe, expect, it } from 'vitest';

import { ResponderAction, Responders } from '@application/workflow';
import type {
  ActionContext,
  ClaimState,
  QuestionAnswerCommand,
  QuestionAnswerResult,
  QuestionAnswers,
  WaitFact,
} from '@application/workflow';
import { WorkflowSessionGoneError } from '@application/workflow';
import type { HandOverReason, PermissionRecommendation } from '@domain/permission';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { FakeWorkflowSessions } from '../../../support/workflow/actions-harness';
import { context, run, step } from '../../../support/workflow/action-context';

const NOW = new Date('2026-12-12T12:00:00.000Z');

const QUESTION = {
  kind: 'question',
  malformed: false,
  questions: [
    {
      id: 'q1',
      header: 'Packages',
      prompt: 'Which package manager?',
      multiSelect: false,
      options: [
        { label: 'pnpm', description: '' },
        { label: 'npm', description: '' },
      ],
    },
  ],
};

const PLAN = { kind: 'plan', markdown: '# Plan\n\n1. Write the parser' };

/** The permission module as a responder sees it. */
class ScriptedAnswers implements QuestionAnswers {
  readonly answered: QuestionAnswerCommand[] = [];
  readonly handedOver: {
    reason: HandOverReason;
    recommendation: PermissionRecommendation | null;
  }[] = [];
  claim: ClaimState = 'claimed';
  result: QuestionAnswerResult = 'answered';

  answer(command: QuestionAnswerCommand): Promise<QuestionAnswerResult> {
    this.answered.push(command);
    return Promise.resolve(this.result);
  }

  handOver(
    _requestId: string,
    reason: HandOverReason,
    recommendation: PermissionRecommendation | null,
  ): Promise<boolean> {
    this.handedOver.push({ reason, recommendation });
    return Promise.resolve(true);
  }

  refusals(): Promise<number> {
    return Promise.resolve(0);
  }

  state(): ClaimState {
    return this.claim;
  }
}

function asked(
  responder: Record<string, unknown>,
  interaction: unknown = QUESTION,
  action = 'question.answer',
  extra: Record<string, unknown> = {},
): ActionContext {
  const base = context({});
  return {
    ...base,
    step: step({ responder, ...extra }, 'answer', action),
    run: run({
      workflowName: 'deps',
      trigger: {
        on: action === 'question.answer' ? 'session.questionAsked' : 'session.planProposed',
        by: null,
        from: null,
        at: NOW.toISOString(),
        eventId: 'answer:req-1',
        data: { requestId: 'req-1', interaction, session: { workspace: '/srv/app' } },
      },
    }),
  };
}

/** The turn the responder ended, holding [structured]. */
const turn = (structured: unknown, outcome = 'completed'): WaitFact => ({
  kind: 'turn',
  reference: 'S1',
  data: { outcome, structured },
});

/** The context once its session opened — what `resume` reads its session from. */
function opened(at: ActionContext, sessionId = 'S1'): ActionContext {
  return {
    ...at,
    run: {
      ...at.run,
      steps: [
        {
          seq: 1,
          step: 'answer',
          status: 'waiting',
          session: { id: sessionId, conversation: null, title: null, workspace: '/srv/app' },
        } as never,
      ],
    },
  };
}

describe('the responder of a question — plan 35, B-13…B-15', () => {
  let sessions: FakeWorkflowSessions;
  let answers: ScriptedAnswers;
  let responders: Responders;
  let action: ResponderAction;

  beforeEach(() => {
    sessions = new FakeWorkflowSessions();
    answers = new ScriptedAnswers();
    responders = new Responders(2);
    action = new ResponderAction(
      'question.answer',
      sessions,
      answers,
      responders,
      new FixedClock(NOW),
    );
  });

  it('opens read-only, in the folder of the session that asked, held to the options — S-71', async () => {
    const outcome = await action.start(asked({ prompt: 'You are the architect.' }));

    expect(outcome).toMatchObject({ kind: 'waiting', wait: { kind: 'turn' } });
    expect(sessions.opened[0]).toMatchObject({
      permissions: 'read-only',
      workspace: '/srv/app',
      outputSchema: { properties: { q1: { enum: ['pnpm', 'npm', 'unsure'] } } },
    });
    expect(sessions.prompts[0]?.text.startsWith('You are the architect.')).toBe(true);
    expect(responders.isResponder('S1')).toBe(true);
    expect(responders.sessionOf('req-1')).toBe('S1');
  });

  it('opens as the agent its step names — the engine, the model and the effort —, the workflow`s and the engine`s defaults else', async () => {
    await action.start(asked({ engine: 'other', model: 'm1', effort: 'high' }));
    await action.start(asked({ model: '  ' }));

    expect(sessions.opened[0]).toMatchObject({ engine: 'other', model: 'm1', effort: 'high' });
    expect(sessions.opened[1]).toMatchObject({ engine: null, model: null, effort: null });
  });

  it('answers with a valid choice it is sure of, and records why — S-78', async () => {
    const at = asked({});
    await action.start(at);

    const outcome = await action.resume(
      opened(at),
      turn({ q1: 'pnpm', why: 'the lockfile is pnpm', confidence: 'high' }),
    );

    expect(answers.answered[0]).toMatchObject({
      decision: 'allow',
      answers: [{ questionId: 'q1', selected: ['pnpm'], other: null }],
      recommendation: { why: 'the lockfile is pnpm', confidence: 'high' },
    });
    expect(outcome).toEqual({
      kind: 'succeeded',
      output: {
        answers: [{ questionId: 'q1', selected: ['pnpm'] }],
        why: 'the lockfile is pnpm',
        confidence: 'high',
        answeredBy: 'responder',
      },
    });
    expect(sessions.closed).toEqual(['S1']);
    expect(responders.isResponder('S1')).toBe(false);
  });

  it('hands a low confidence to the person as a recommendation; medium exactly answers — S-79', async () => {
    const at = asked({ minConfidence: 'medium' });
    await action.start(at);

    const low = await action.resume(
      opened(at),
      turn({ q1: 'npm', why: 'maybe', confidence: 'low' }),
    );
    expect(answers.handedOver).toEqual([
      {
        reason: 'lowConfidence',
        recommendation: {
          answers: [{ questionId: 'q1', selected: ['npm'], other: null }],
          why: 'maybe',
          confidence: 'low',
        },
      },
    ]);
    expect(low).toMatchObject({ kind: 'succeeded', output: { handedOver: 'lowConfidence' } });

    await action.start(at);
    await action.resume(opened(at, 'S2'), turn({ q1: 'npm', why: 'ok', confidence: 'medium' }));
    expect(answers.answered).toHaveLength(1);
  });

  it('hands `unsure` to the person without a recommendation — S-80', async () => {
    const at = asked({});
    await action.start(at);

    const outcome = await action.resume(
      opened(at),
      turn({ q1: 'unsure', why: '?', confidence: 'low' }),
    );

    expect(answers.handedOver).toEqual([{ reason: 'unsure', recommendation: null }]);
    expect(outcome).toEqual({
      kind: 'succeeded',
      output: { answeredBy: 'responder', handedOver: 'unsure' },
    });
  });

  it('does not offer `unsure` when the step forbids it, and reads it as an invalid output — S-80', async () => {
    const at = asked({ allowUnsure: false });
    await action.start(at);
    expect(sessions.opened[0]?.outputSchema).toMatchObject({
      properties: { q1: { enum: ['pnpm', 'npm'] } },
    });

    const outcome = await action.resume(
      opened(at),
      turn({ q1: 'unsure', why: '?', confidence: 'low' }),
    );

    expect(outcome).toMatchObject({ kind: 'failed', error: { kind: 'invalidOutput' } });
    expect(answers.handedOver).toEqual([{ reason: 'invalidOutput', recommendation: null }]);
  });

  it('hands an output out of its schema to the person — S-81', async () => {
    const at = asked({});
    await action.start(at);

    const outcome = await action.resume(opened(at), turn({ q1: 'yarn', confidence: 'high' }));

    expect(outcome).toMatchObject({ kind: 'failed', error: { kind: 'invalidOutput' } });
  });

  it('fails as the session did, and hands it to the person, when the turn did not end well — S-83', async () => {
    const at = asked({});
    await action.start(at);

    const outcome = await action.resume(opened(at), turn(null, 'failed'));

    expect(outcome).toMatchObject({ kind: 'failed', error: { kind: 'sessionFailed' } });
    expect(answers.handedOver).toEqual([{ reason: 'failed', recommendation: null }]);
  });

  it('times out when its deadline handed the request back during the turn — S-82, S-84', async () => {
    const at = asked({});
    await action.start(at);
    answers.claim = 'handedOver';

    const outcome = await action.resume(opened(at), turn(null, 'interrupted'));

    expect(outcome).toEqual({ kind: 'failed', error: { kind: 'timeout', params: {} } });
    expect(answers.answered).toEqual([]);
  });

  it('ends skipped, its session closed, when the request was settled while it thought — by the person, or by the session that asked closing (S-36)', async () => {
    const at = asked({});
    await action.start(at);
    answers.claim = 'settled';

    const outcome = await action.resume(opened(at), turn({ q1: 'pnpm', confidence: 'high' }));

    expect(outcome).toMatchObject({ kind: 'succeeded', skipped: true });
    expect(answers.answered).toEqual([]);
    expect(answers.handedOver).toEqual([]);
    expect(sessions.closed).toEqual(['S1']);
  });

  it('reopens the conversation of the workflow`s folder when persistent — S-74', async () => {
    const first = asked({});
    await action.start(first);
    await action.resume(opened(first), turn({ q1: 'pnpm', why: 'w', confidence: 'high' }));

    await action.start(asked({}));

    expect(sessions.opened[1]?.resume).toEqual({ engine: 'claude', id: 'conv-1' });
    expect(sessions.live.size).toBe(1);
  });

  it('opens a new conversation each time when the engine cannot resume, or per request — S-75', async () => {
    sessions.resumable = false;
    const first = asked({});
    await action.start(first);
    await action.resume(opened(first), turn({ q1: 'pnpm', confidence: 'high' }));
    await action.start(asked({ lifetime: 'perRequest' }));

    expect(sessions.opened[1]?.resume).toBeNull();
  });

  it('opens a new conversation when the kept one is gone', async () => {
    const first = asked({});
    await action.start(first);
    await action.resume(opened(first), turn({ q1: 'pnpm', confidence: 'high' }));
    sessions.failWith = new WorkflowSessionGoneError();

    const outcome = await action.start(asked({}));

    expect(outcome).toMatchObject({ kind: 'waiting', wait: { kind: 'turn' } });
    expect(sessions.opened.at(-1)?.resume).toBeNull();
  });

  it('waits for a place at its own ceiling, and answers when one frees — S-76, S-122', async () => {
    responders = new Responders(1);
    action = new ResponderAction(
      'question.answer',
      sessions,
      answers,
      responders,
      new FixedClock(NOW),
    );
    const first = asked({});
    await action.start(first);

    const second = await action.start(asked({}));
    expect(second).toEqual({
      kind: 'waiting',
      wait: { kind: 'time', reference: null, wakeAt: new Date(NOW.getTime() + 5_000) },
    });

    await action.resume(opened(first), turn({ q1: 'pnpm', confidence: 'high' }));
    const again = await action.resume(asked({}), { kind: 'time', reference: null, data: {} });
    expect(again).toMatchObject({ kind: 'waiting', wait: { kind: 'turn' } });
  });

  it('waits for a place when the installation has none either', async () => {
    sessions.capacity = 0;

    const outcome = await action.start(asked({}));

    expect(outcome).toMatchObject({ kind: 'waiting', wait: { kind: 'time' } });
    expect(responders.reserve()).toBe(true);
  });

  it('gives up with noCapacity once its deadline handed the request back — S-77', async () => {
    answers.claim = 'handedOver';

    const outcome = await action.resume(asked({}), { kind: 'time', reference: null, data: {} });

    expect(outcome).toEqual({ kind: 'failed', error: { kind: 'noCapacity', params: {} } });
  });

  it('hands the request to the person when the session will not open', async () => {
    sessions.failWith = new Error('engine down');

    const outcome = await action.start(asked({}));

    expect(outcome).toMatchObject({ kind: 'failed', error: { kind: 'sessionFailed' } });
    expect(answers.handedOver).toEqual([{ reason: 'failed', recommendation: null }]);
    expect(responders.reserve()).toBe(true);
  });
});

describe('the reviewer of a plan — plan 35, B-16', () => {
  let sessions: FakeWorkflowSessions;
  let answers: ScriptedAnswers;
  let action: ResponderAction;

  beforeEach(() => {
    sessions = new FakeWorkflowSessions();
    answers = new ScriptedAnswers();
    action = new ResponderAction(
      'plan.decide',
      sessions,
      answers,
      new Responders(2),
      new FixedClock(NOW),
    );
  });

  it('reads the plan, and approves it in its next mode when sure — S-85, S-86', async () => {
    const at = asked({ prompt: 'You are the reviewer.' }, PLAN, 'plan.decide', {
      thenMode: 'acceptEdits',
    });
    await action.start(at);
    expect(sessions.prompts[0]?.text).toContain('1. Write the parser');

    const outcome = await action.resume(
      opened(at),
      turn({ decision: 'approve', reason: 'fine', confidence: 'high' }),
    );

    expect(answers.answered[0]).toMatchObject({ decision: 'allow', thenMode: 'acceptEdits' });
    expect(outcome).toMatchObject({
      kind: 'succeeded',
      output: { decision: 'approve', answeredBy: 'responder' },
    });
  });

  it('refuses it with its reason for the agent — S-87', async () => {
    const at = asked({}, PLAN, 'plan.decide');
    await action.start(at);

    await action.resume(
      opened(at),
      turn({ decision: 'reject', reason: 'add the tests first', confidence: 'high' }),
    );

    expect(answers.answered[0]).toMatchObject({
      decision: 'deny',
      reason: 'add the tests first',
      thenMode: 'ask',
    });
  });

  it('hands a doubtful or a reasonless decision to the person — S-88', async () => {
    const at = asked({}, PLAN, 'plan.decide');
    await action.start(at);
    await action.resume(opened(at), turn({ decision: 'approve', reason: 'hm', confidence: 'low' }));
    expect(answers.handedOver[0]).toMatchObject({
      reason: 'lowConfidence',
      recommendation: { decision: 'approve', why: 'hm', confidence: 'low' },
    });

    await action.start(at);
    const reasonless = await action.resume(
      opened(at, 'S2'),
      turn({ decision: 'reject', reason: ' ', confidence: 'high' }),
    );
    expect(reasonless).toMatchObject({ kind: 'failed', error: { kind: 'invalidOutput' } });

    await action.start(at);
    await action.resume(
      opened(at, 'S3'),
      turn({ decision: 'unsure', reason: '', confidence: 'low' }),
    );
    expect(answers.handedOver.at(-1)).toEqual({ reason: 'unsure', recommendation: null });
  });
});

describe('what a responder makes of a run that says little', () => {
  let sessions: FakeWorkflowSessions;
  let answers: ScriptedAnswers;

  beforeEach(() => {
    sessions = new FakeWorkflowSessions();
    answers = new ScriptedAnswers();
  });

  const responder = (action: 'question.answer' | 'plan.decide' = 'question.answer') =>
    new ResponderAction(action, sessions, answers, new Responders(2), new FixedClock(NOW));

  /** [at] with its trigger's data replaced by [data]. */
  function saying(at: ActionContext, data: Record<string, unknown>): ActionContext {
    return { ...at, run: { ...at.run, trigger: { ...at.run.trigger!, data } } };
  }

  it('opens where the step says, with the default role, when the request names no folder', async () => {
    const plain = asked(null as never);
    for (const data of [
      { requestId: 'req-1', interaction: QUESTION },
      { requestId: 'req-1', interaction: QUESTION, session: { workspace: 7 } },
    ]) {
      await responder().start(saying(plain, data));
    }

    expect(sessions.opened.map((each) => each.workspace)).toEqual(['', '']);
    expect(sessions.prompts[0]?.text.startsWith('You are the architect of this project.')).toBe(
      true,
    );
  });

  it('opens with no role when its action has none of its own', async () => {
    await responder().start(asked({}, QUESTION, 'note.write'));

    expect(sessions.prompts[0]?.text.startsWith('\n')).toBe(true);
  });

  it('answers a low confidence when the step settles for it, and hands a medium one at `high`', async () => {
    const low = asked({ minConfidence: 'low' });
    await responder().resume(opened(low), turn({ q1: 'npm', why: 'a guess', confidence: 'low' }));
    expect(answers.answered).toHaveLength(1);

    const high = asked({ minConfidence: 'high' });
    await responder().resume(
      opened(high),
      turn({ q1: 'npm', why: 'likely', confidence: 'medium' }),
    );
    expect(answers.handedOver).toMatchObject([{ reason: 'lowConfidence' }]);
  });

  it('answers several choices, and keeps no `why` it was not given', async () => {
    const several = {
      ...QUESTION,
      questions: [{ ...QUESTION.questions[0], multiSelect: true }],
    };
    const at = asked({}, several);

    const outcome = await responder().resume(
      opened(at),
      turn({ q1: ['pnpm', 'npm'], why: '  ', confidence: 'high' }),
    );

    expect(answers.answered[0]).toMatchObject({
      answers: [{ questionId: 'q1', selected: ['pnpm', 'npm'] }],
    });
    expect(outcome).toEqual({
      kind: 'succeeded',
      output: {
        answers: [{ questionId: 'q1', selected: ['pnpm', 'npm'] }],
        confidence: 'high',
        answeredBy: 'responder',
      },
    });
  });

  it('reviews an empty plan when the request carries none', async () => {
    const at = asked({}, null, 'plan.decide');
    for (const interaction of [null, { kind: 'plan', markdown: 3 }]) {
      await responder('plan.decide').start(saying(at, { requestId: 'req-1', interaction }));
    }

    expect(sessions.prompts).toHaveLength(2);
    expect(sessions.prompts[0]?.text).toBe(sessions.prompts[1]?.text);
  });

  it('fails as the wait ended when no session is left to close, and the fact says no outcome', async () => {
    const at = asked({});

    const outcome = await responder().resume(at, { kind: 'close', reference: null, data: {} });

    expect(sessions.closed).toEqual([]);
    expect(answers.handedOver).toEqual([{ reason: 'failed', recommendation: null }]);
    expect(outcome).toEqual({
      kind: 'failed',
      error: { kind: 'sessionFailed', params: { cause: 'close' } },
    });
  });
});
