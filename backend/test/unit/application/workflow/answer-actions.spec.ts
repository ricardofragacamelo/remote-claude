import { describe, expect, it } from 'vitest';

import {
  PlanDecideAction,
  QuestionAnswerAction,
  answererOf,
  requestIdOf,
  valueFrom,
} from '@application/workflow';
import type {
  ActionContext,
  ActionHandler,
  ClaimState,
  HandOverWhy,
  QuestionAnswerCommand,
  QuestionAnswerResult,
  QuestionAnswers,
  WaitFact,
} from '@application/workflow';

import { context, run, step } from '../../../support/workflow/action-context';

const INTERACTION = {
  kind: 'question',
  malformed: false,
  questions: [
    {
      id: 'q1',
      header: 'Packages',
      multiSelect: false,
      options: [{ label: 'pnpm' }, { label: 'npm' }],
    },
  ],
};

/** The permission module, as a run sees it: what was answered and handed back, and what it says. */
class ScriptedAnswers implements QuestionAnswers {
  readonly answered: QuestionAnswerCommand[] = [];
  readonly handedOver: { requestId: string; reason: HandOverWhy }[] = [];

  constructor(private readonly result: QuestionAnswerResult = 'answered') {}

  answer(command: QuestionAnswerCommand): Promise<QuestionAnswerResult> {
    this.answered.push(command);
    return Promise.resolve(this.result);
  }

  refusals(): Promise<number> {
    return Promise.resolve(0);
  }

  state(): ClaimState {
    return 'claimed';
  }

  handOver(requestId: string, reason: HandOverWhy): Promise<boolean> {
    this.handedOver.push({ requestId, reason });
    return Promise.resolve(true);
  }
}

/** A context of a run a question started — the request and its interaction in its trigger. */
function asked(
  fields: Record<string, unknown>,
  action = 'question.answer',
  scope: Record<string, unknown> = {},
  interaction: unknown = INTERACTION,
): ActionContext {
  const base = context(fields);
  const own = step(fields, 'answer', action);
  return {
    ...base,
    step: own,
    run: run({
      workflowName: 'deps',
      trigger: {
        on: 'session.questionAsked',
        by: null,
        from: null,
        at: '2026-12-12T12:00:00.000Z',
        eventId: 'answer:req-1',
        data: { requestId: 'req-1', interaction },
      },
    }),
    scope: { ...base.scope, ...scope },
  };
}

describe('question.answer with a fixed answer — plan 35, B-11', () => {
  it('answers the request it took, as this workflow, run and step — S-58', async () => {
    const answers = new ScriptedAnswers();

    const outcome = await new QuestionAnswerAction(answers).start(
      asked({ answers: { Packages: 'pnpm' } }),
    );

    expect(answers.answered).toEqual([
      {
        requestId: 'req-1',
        answerer: { workflowId: 'wf-1', workflowName: 'deps', runId: 'run-1', step: 'answer' },
        decision: 'allow',
        answers: [{ questionId: 'q1', selected: ['pnpm'], other: null }],
      },
    ]);
    expect(outcome).toEqual({
      kind: 'succeeded',
      output: { answers: [{ questionId: 'q1', selected: ['pnpm'] }], answeredBy: 'fixed' },
    });
  });

  it('hands the request to the person and fails the step when the answer does not fit — S-61', async () => {
    const answers = new ScriptedAnswers();

    const outcome = await new QuestionAnswerAction(answers).start(
      asked({ answers: { Packages: 'yarn' } }),
    );

    expect(answers.answered).toEqual([]);
    expect(answers.handedOver).toEqual([{ requestId: 'req-1', reason: 'invalidAnswer' }]);
    expect(outcome).toEqual({
      kind: 'failed',
      error: { kind: 'invalidAnswer', params: { rule: 'notAnOption', question: 'Packages' } },
    });
  });

  it('says no question when the trigger carries none', async () => {
    const answers = new ScriptedAnswers();

    const outcome = await new QuestionAnswerAction(answers).start(
      asked({ answers: { Packages: 'pnpm' } }, 'question.answer', {}, null),
    );

    expect(outcome).toEqual({
      kind: 'failed',
      error: { kind: 'invalidAnswer', params: { rule: 'notAQuestion' } },
    });
  });

  it('takes the answers an earlier step gave, by path or as a list — S-64', async () => {
    const answers = new ScriptedAnswers();
    const action = new QuestionAnswerAction(answers);

    await action.start(
      asked({ from: '{{ steps.pick.output.answers }}' }, 'question.answer', {
        steps: { pick: { output: { answers: { Packages: 'npm' } } } },
      }),
    );
    await action.start(
      asked({ from: '{{ steps.pick.output.answers }}' }, 'question.answer', {
        steps: { pick: { output: { answers: [{ questionId: 'q1', selected: ['pnpm'] }] } } },
      }),
    );
    await action.start(
      asked({ from: '{{ steps.pick.output.answers }}' }, 'question.answer', {
        steps: {
          pick: { output: { answers: [{ questionId: 'q1', selected: [], other: 'bun' }] } },
        },
      }),
    );

    expect(answers.answered.map((command) => command.answers)).toEqual([
      [{ questionId: 'q1', selected: ['npm'], other: null }],
      [{ questionId: 'q1', selected: ['pnpm'], other: null }],
      [{ questionId: 'q1', selected: [], other: 'bun' }],
    ]);
  });

  it('reads a `from` that is more than one expression as JSON, and refuses what is not answers — S-64', async () => {
    const answers = new ScriptedAnswers();
    const action = new QuestionAnswerAction(answers);

    const json = await action.start(
      asked({ from: '{"Packages": "{{ steps.pick.output.choice }}"}' }, 'question.answer', {
        steps: { pick: { output: { choice: 'pnpm' } } },
      }),
    );
    const text = await action.start(
      asked({ from: 'pnpm {{ steps.pick.output.choice }}' }, 'question.answer', {
        steps: { pick: { output: { choice: 'pnpm' } } },
      }),
    );

    expect(json.kind).toBe('succeeded');
    expect(text).toMatchObject({ kind: 'failed', error: { params: { rule: 'shape' } } });
  });

  it('ends skipped when the person answered first, and the run goes on — S-65', async () => {
    const outcome = await new QuestionAnswerAction(new ScriptedAnswers('answeredBefore')).start(
      asked({ answers: { Packages: 'pnpm' } }),
    );

    expect(outcome).toEqual({ kind: 'succeeded', output: { answeredBy: 'person' }, skipped: true });
  });

  it.each(['handedOver', 'notClaimed'] as const)(
    'fails with invalidAnswer when the answer came to %s',
    async (result) => {
      const outcome = await new QuestionAnswerAction(new ScriptedAnswers(result)).start(
        asked({ answers: { Packages: 'pnpm' } }),
      );

      expect(outcome).toEqual({
        kind: 'failed',
        error: { kind: 'invalidAnswer', params: { rule: result } },
      });
    },
  );

  it('hands a responder step to the responder', async () => {
    const responder: ActionHandler = {
      action: 'question.answer',
      start: () => Promise.resolve({ kind: 'succeeded', output: { by: 'responder' } }),
    };

    const outcome = await new QuestionAnswerAction(new ScriptedAnswers(), responder).start(
      asked({ responder: { prompt: 'architect' } }),
    );

    expect(outcome).toEqual({ kind: 'succeeded', output: { by: 'responder' } });
  });
});

describe('plan.decide with a fixed decision — plan 35, B-12', () => {
  const proposed = (fields: Record<string, unknown>, scope: Record<string, unknown> = {}) =>
    asked(fields, 'plan.decide', scope, { kind: 'plan', markdown: '# Plan' });

  it('approves the plan, and it goes on in the mode the step says — S-66', async () => {
    const answers = new ScriptedAnswers();

    const outcome = await new PlanDecideAction(answers).start(
      proposed({ decision: 'approve', thenMode: 'acceptEdits' }),
    );

    expect(answers.answered[0]).toMatchObject({
      decision: 'allow',
      reason: null,
      thenMode: 'acceptEdits',
    });
    expect(outcome).toEqual({
      kind: 'succeeded',
      output: { decision: 'approve', answeredBy: 'fixed' },
    });
  });

  it('refuses it with the reason, filled from the run — S-66', async () => {
    const answers = new ScriptedAnswers();

    await new PlanDecideAction(answers).start(
      proposed(
        { decision: 'reject', reason: 'cover {{ inputs.area }} first' },
        { inputs: { area: 'the parser' } },
      ),
    );

    expect(answers.answered[0]).toMatchObject({
      decision: 'deny',
      reason: 'cover the parser first',
      thenMode: 'ask',
    });
  });

  it('takes the decision an earlier step gave', async () => {
    const answers = new ScriptedAnswers();

    await new PlanDecideAction(answers).start(
      proposed(
        { from: '{{ steps.review.output.structured }}' },
        {
          steps: {
            review: { output: { structured: { decision: 'reject', reason: 'no tests' } } },
          },
        },
      ),
    );

    expect(answers.answered[0]).toMatchObject({ decision: 'deny', reason: 'no tests' });
  });

  it.each([
    [
      'no decision',
      { from: '{{ steps.review.output.structured }}' },
      { review: { output: { structured: { verdict: 'ok' } } } },
    ],
    [
      'a refusal without why',
      { from: '{{ steps.review.output.structured }}' },
      { review: { output: { structured: { decision: 'reject' } } } },
    ],
    [
      'nothing at all',
      { from: '{{ steps.review.output.text }}' },
      { review: { output: { text: 'yes' } } },
    ],
  ])('hands the plan to the person on %s', async (_case, fields, steps) => {
    const answers = new ScriptedAnswers();

    const outcome = await new PlanDecideAction(answers).start(proposed(fields, { steps }));

    expect(answers.handedOver).toEqual([{ requestId: 'req-1', reason: 'invalidAnswer' }]);
    expect(outcome).toMatchObject({ kind: 'failed', error: { kind: 'invalidAnswer' } });
  });

  it('ends skipped when the person decided first', async () => {
    const outcome = await new PlanDecideAction(new ScriptedAnswers('answeredBefore')).start(
      proposed({ decision: 'approve' }),
    );

    expect(outcome).toMatchObject({ kind: 'succeeded', skipped: true });
  });

  it('hands a reviewer step to the reviewer', async () => {
    const reviewer: ActionHandler = {
      action: 'plan.decide',
      start: () => Promise.resolve({ kind: 'succeeded', output: { by: 'reviewer' } }),
    };

    const outcome = await new PlanDecideAction(new ScriptedAnswers(), reviewer).start(
      proposed({ responder: { prompt: 'reviewer' } }),
    );

    expect(outcome).toEqual({ kind: 'succeeded', output: { by: 'reviewer' } });
  });
});

describe('an answer step woken by the fact it waited for — plan 35, B-13', () => {
  const turn: WaitFact = { kind: 'turn', reference: null, data: { outcome: 'completed' } };

  it.each([
    [
      'question.answer',
      (handler: ActionHandler) => new QuestionAnswerAction(new ScriptedAnswers(), handler),
    ],
    [
      'plan.decide',
      (handler: ActionHandler) => new PlanDecideAction(new ScriptedAnswers(), handler),
    ],
  ] as const)('wakes the responder of %s, with the fact', async (action, build) => {
    const woken: unknown[] = [];
    const responder: ActionHandler = {
      action,
      start: () => Promise.resolve({ kind: 'waiting', wait: { kind: 'turn', reference: null } }),
      resume(_context, fact) {
        woken.push(fact, this.action);
        return Promise.resolve({ kind: 'succeeded', output: { by: 'responder' } });
      },
    };

    const outcome = await build(responder).resume(asked({ responder: {} }, action), turn);

    expect(outcome).toEqual({ kind: 'succeeded', output: { by: 'responder' } });
    // Called on the responder itself: a class keeps its collaborators on `this`.
    expect(woken).toEqual([turn, action]);
  });

  it.each([
    ['question.answer', new QuestionAnswerAction(new ScriptedAnswers())],
    ['plan.decide', new PlanDecideAction(new ScriptedAnswers())],
    [
      'question.answer, with a responder that never waits',
      new QuestionAnswerAction(new ScriptedAnswers(), {
        action: 'question.answer',
        start: () => Promise.resolve({ kind: 'succeeded', output: {} }),
      }),
    ],
  ] as const)(
    'keeps the fact as the output of %s, with nothing to wake',
    async (_name, handler) => {
      const outcome = await handler.resume(asked({}), turn);

      expect(outcome).toEqual({ kind: 'succeeded', output: { outcome: 'completed' } });
    },
  );
});

describe('what an answer step reads of its run', () => {
  it('reads no request of a trigger that carries none, and no workflow of an imported run', () => {
    expect(requestIdOf(run({ trigger: { on: 'manual' } }))).toBe('');
    expect(requestIdOf(run({ trigger: { on: 'manual', data: { requestId: 7 } } }))).toBe('');
    expect(answererOf({ ...context({}), run: run({ workflowId: null }) }).workflowId).toBe('');
  });

  it('fails on an expression it cannot read, and reads a step with no `from` as empty', () => {
    expect(() => valueFrom(context({ from: '{{ !! }}' }), '{{ !! }}')).toThrow();
    expect(valueFrom(context({}), 'plain')).toBe('');
  });
});
