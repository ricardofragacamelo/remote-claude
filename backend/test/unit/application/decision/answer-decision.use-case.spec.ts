import { describe, expect, it } from 'vitest';

import {
  Decision,
  DecisionAlreadyAnsweredError,
  DecisionAnswerInvalidError,
  DecisionGoneError,
  DecisionNotAnswerableHereError,
  DecisionNotFoundError,
  DecisionNotOwnedError,
} from '@domain/decision';
import type { DecisionAnswer } from '@domain/decision';
import {
  DECISION_STRANGER,
  aPendingPermission,
  aQuestion,
  anOpening,
  recommending,
} from '../../../support/builders/decision.builder';
import { aDecisionBox, FROM_WEB } from './decision-harness';

const pick = (option: string): DecisionAnswer[] => [
  { questionId: 'q1', selected: [option], text: null, other: null },
];

describe('answering a decision (plan 31, B-06)', () => {
  it('answers, publishes and leaves the choice in the trail — never a text — S-27, S-36', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());

    const view = await box.answer.execute({
      decisionId: opened.id,
      answers: pick('b'),
      answerer: FROM_WEB,
    });

    expect(view).toMatchObject({ status: 'answered', answeredBy: 'user', answeredFrom: 'web' });
    expect(box.events.events).toEqual(['opened', 'answered']);
    expect(box.trail.kinds).toEqual(['decision.answered']);
    expect(box.trail.appended[0]?.snapshot()).toMatchObject({
      subjectId: opened.id,
      subjectLabel: 'Pick a way',
      details: {
        source: 'explicit',
        answeredFrom: 'web',
        deviceId: null,
        address: '10.0.0.7',
        choices: [{ questionId: 'q1', selected: ['b'], withText: false, withOther: false }],
      },
    });
  });

  it('records that a text was given, never the text', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening({ questions: [aQuestion('text')] }));

    await box.answer.execute({
      decisionId: opened.id,
      answers: [{ questionId: 'q1', selected: [], text: 'a secret plan', other: null }],
      answerer: FROM_WEB,
    });

    expect(JSON.stringify(box.trail.appended[0]?.snapshot())).not.toContain('a secret plan');
    expect(box.trail.appended[0]?.snapshot().details).toMatchObject({
      choices: [{ withText: true }],
    });
  });

  it("refuses somebody else's decision and one that is not there — S-28", async () => {
    const box = aDecisionBox();
    const theirs = await box.open.execute(anOpening({ userId: DECISION_STRANGER }));

    await expect(
      box.answer.execute({ decisionId: theirs.id, answers: pick('a'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionNotOwnedError);
    await expect(
      box.answer.execute({ decisionId: 'nope', answers: pick('a'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionNotFoundError);
  });

  it('refuses a withdrawn one with the reason — S-31', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    await box.close.supersede(opened.id, 'run stopped');

    await expect(
      box.answer.execute({ decisionId: opened.id, answers: pick('a'), answerer: FROM_WEB }),
    ).rejects.toMatchObject({ code: 'DECISION_GONE', params: { reason: 'superseded' } });
  });

  it('says who won to the same answer sent again, with no second event — S-32', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    const phone = { ...FROM_WEB, from: 'mobile' as const, deviceId: 'dev-1' };
    await box.answer.execute({ decisionId: opened.id, answers: pick('b'), answerer: phone });

    await expect(
      box.answer.execute({ decisionId: opened.id, answers: pick('b'), answerer: phone }),
    ).rejects.toMatchObject({
      code: 'DECISION_ALREADY_ANSWERED',
      params: { answeredFrom: 'mobile', answeredByDeviceId: 'dev-1' },
    });
    expect(box.events.events).toEqual(['opened', 'answered']);
  });

  it('loses the race to an answer that landed between the read and the write — S-22', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    box.decisions.beforeSettle = (id) => {
      const current = box.decisions.rows.get(id);
      if (current?.isOpen === true) {
        box.decisions.put(
          current.answer(pick('c'), {
            author: 'user',
            from: 'mobile',
            deviceId: 'dev-2',
            at: box.clock.now(),
          }),
        );
      }
    };

    await expect(
      box.answer.execute({ decisionId: opened.id, answers: pick('b'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionAlreadyAnsweredError);
    expect(box.trail.kinds).toEqual([]);
  });

  it('loses the race to a withdrawal as a 410', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    box.decisions.beforeSettle = (id) => {
      const current = box.decisions.rows.get(id);
      if (current?.isOpen === true) {
        box.decisions.put(current.close('cancelled', null, box.clock.now()));
      }
    };

    await expect(
      box.answer.execute({ decisionId: opened.id, answers: pick('b'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionGoneError);
  });

  it('refuses answers that do not fit, and the decision stays open — S-09', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());

    await expect(
      box.answer.execute({ decisionId: opened.id, answers: pick('zzz'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionAnswerInvalidError);
    expect(box.decisions.rows.get(opened.id)?.isOpen).toBe(true);
  });

  it('sends a projected request to the permission flow, and refuses a stranger or a gone one — S-42', async () => {
    const box = aDecisionBox();
    box.pending.pending.push(aPendingPermission({ requestId: 'r1' }));
    box.pending.pending.push(
      aPendingPermission({ requestId: 'r2', userId: DECISION_STRANGER.value }),
    );

    await expect(
      box.answer.execute({ decisionId: 'permission:r1', answers: pick('a'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionNotAnswerableHereError);
    await expect(
      box.answer.execute({ decisionId: 'permission:r2', answers: pick('a'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionNotOwnedError);
    await expect(
      box.answer.execute({ decisionId: 'permission:r9', answers: pick('a'), answerer: FROM_WEB }),
    ).rejects.toThrow(DecisionNotFoundError);
  });
});

describe('answering in a batch — D-14', () => {
  it('answers three, says who won one and leaves an unfitting one — S-33', async () => {
    const box = aDecisionBox();
    const ids: string[] = [];
    for (const key of ['a', 'b', 'c', 'd']) {
      ids.push((await box.open.execute(anOpening({ idempotencyKey: key }))).id);
    }
    const unfitting = await box.open.execute(anOpening({ idempotencyKey: 'e' }));
    // A recommendation that no longer fits — the shape a bug of whoever opened it would leave.
    const stored = box.decisions.rows.get(unfitting.id);
    if (stored !== undefined) {
      box.decisions.put(
        Decision.restore({
          ...stored.snapshot(),
          questions: [aQuestion('single', { recommendation: recommending({ option: 'z' }) })],
        }),
      );
    }
    await box.answer.execute({ decisionId: ids[3] ?? '', answers: pick('a'), answerer: FROM_WEB });

    const outcomes = await box.batch.execute([...ids, unfitting.id], FROM_WEB);

    expect(outcomes.map((outcome) => outcome.outcome)).toEqual([
      'answered',
      'answered',
      'answered',
      'alreadyAnswered',
      'invalid',
    ]);
    expect(outcomes[3]?.decision?.status).toBe('answered');
  });

  it('leaves a decision not totally recommended open and intact — S-100', async () => {
    const box = aDecisionBox();
    const partly = await box.open.execute(
      anOpening({
        questions: [
          aQuestion('confirm', { id: 'q1', recommendation: recommending({ option: 'yes' }) }),
          aQuestion('confirm', { id: 'q2' }),
        ],
      }),
    );

    const [outcome] = await box.batch.execute([partly.id], FROM_WEB);

    expect(outcome).toMatchObject({ outcome: 'notRecommended', decision: { status: 'open' } });
    expect(box.decisions.rows.get(partly.id)?.isOpen).toBe(true);
  });

  it('counts a repeated id once; a projected one, a stranger and a gone one end on their own — S-34', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening({ idempotencyKey: 'a' }));
    const gone = await box.open.execute(anOpening({ idempotencyKey: 'b' }));
    await box.close.cancel(gone.id, null);
    const theirs = await box.open.execute(
      anOpening({ idempotencyKey: 'c', userId: DECISION_STRANGER }),
    );
    box.pending.pending.push(aPendingPermission({ requestId: 'r1' }));

    const outcomes = await box.batch.execute(
      [opened.id, opened.id, 'permission:r1', theirs.id, gone.id, 'nope'],
      FROM_WEB,
    );

    expect(outcomes.map((outcome) => [outcome.outcome, outcome.decision?.status ?? null])).toEqual([
      ['answered', 'answered'],
      ['notAnswerableHere', null],
      ['notFound', null],
      ['gone', 'cancelled'],
      ['notFound', null],
    ]);
  });

  it('fails the batch when the database fails, rather than calling it a refusal', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    box.decisions.failure = new Error('database down');

    await expect(box.batch.execute([opened.id], FROM_WEB)).rejects.toThrow('database down');
  });
});
