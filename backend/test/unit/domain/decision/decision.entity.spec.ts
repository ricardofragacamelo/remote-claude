import { describe, expect, it } from 'vitest';

import { Decision, DecisionGoneError } from '@domain/decision';
import type { DecisionAnswering } from '@domain/decision';
import {
  DECISION_NOW,
  aDecision,
  aQuestion,
  anOpening,
  recommending,
} from '../../../support/builders/decision.builder';

const later = new Date(DECISION_NOW.getTime() + 5_000);
const byPhone: DecisionAnswering = { author: 'user', from: 'mobile', deviceId: 'dev-1', at: later };
const answers = [{ questionId: 'q1', selected: ['b'], text: null, other: null }];

describe('Decision — one decision of the box (plan 31, B-04)', () => {
  it('opens open, with nothing answered, seen or reminded', () => {
    const decision = aDecision();

    expect(decision.status).toBe('open');
    expect(decision.isOpen).toBe(true);
    expect(decision.winner).toBeNull();
    expect(decision.snapshot()).toMatchObject({
      answer: [],
      seenAt: null,
      remindersSent: 0,
      closedAt: null,
      createdAt: DECISION_NOW,
    });
    expect(Decision.restore(decision.snapshot()).snapshot()).toEqual(decision.snapshot());
  });

  it('is answered once, and says who won to the second answer — S-15', () => {
    const answered = aDecision().answer(answers, byPhone);
    const again = answered.answer(
      [{ questionId: 'q1', selected: ['c'], text: null, other: null }],
      { author: 'user', from: 'web', deviceId: null, at: DECISION_NOW },
    );

    expect(answered.status).toBe('answered');
    expect(answered.snapshot()).toMatchObject({ answer: answers, closedAt: later });
    expect(again).toBe(answered);
    expect(again.winner).toEqual({
      answeredBy: 'user',
      answeredFrom: 'mobile',
      answeredByDeviceId: 'dev-1',
      answeredAt: later,
    });
  });

  it('goes open → superseded and open → cancelled, and an end stays as it is — S-16, S-30', () => {
    const superseded = aDecision().close('superseded', 'run stopped', later);
    const cancelled = aDecision().close('cancelled', null, later);

    expect(superseded.snapshot()).toMatchObject({
      status: 'superseded',
      closedReason: 'run stopped',
      closedAt: later,
    });
    expect(cancelled.status).toBe('cancelled');
    expect(superseded.close('cancelled', 'x', DECISION_NOW)).toBe(superseded);
    expect(() => superseded.answer(answers, byPhone)).toThrow(DecisionGoneError);
    expect(() => cancelled.answer(answers, byPhone)).toThrow(
      expect.objectContaining({ reason: 'cancelled', params: { reason: 'cancelled' } }),
    );
  });

  it('answers with the recommendations by the deadline on `recommended` — S-17', () => {
    const deadline = new Date(DECISION_NOW.getTime() + 60_000);
    const decision = aDecision(undefined, { deadline, onDeadline: 'recommended' });

    expect(decision.expire(DECISION_NOW)).toBe(decision);

    const expired = decision.expire(deadline);
    expect(expired.snapshot()).toMatchObject({
      status: 'answered',
      answeredBy: 'deadline',
      answeredFrom: null,
      answer: [{ questionId: 'q1', selected: ['b'], text: null, other: null }],
      answeredAt: deadline,
    });
  });

  it('expires with no answer on `stop`, and an answered one does not expire — S-18', () => {
    const deadline = new Date(DECISION_NOW.getTime() + 60_000);
    const decision = aDecision(undefined, { deadline, onDeadline: 'stop' });
    const expired = decision.expire(later.getTime() > deadline.getTime() ? later : deadline);

    expect(expired.snapshot()).toMatchObject({ status: 'expired', answer: [], closedAt: deadline });
    expect(() => expired.answer(answers, byPhone)).toThrow(DecisionGoneError);
    expect(aDecision().expire(deadline).status).toBe('open');
    const answered = decision.answer(answers, byPhone);
    expect(answered.expire(deadline)).toBe(answered);
  });

  it('expires on `recommended` when the recommendations can no longer be sent', () => {
    const deadline = new Date(DECISION_NOW.getTime() + 60_000);
    const decision = Decision.restore({
      ...aDecision(undefined, { deadline, onDeadline: 'recommended' }).snapshot(),
      questions: [aQuestion('confirm')],
    });

    expect(decision.expire(deadline).status).toBe('expired');
  });

  it('keeps the first instant it was seen — S-35', () => {
    const seen = aDecision().markSeen(later);

    expect(seen.snapshot().seenAt).toEqual(later);
    expect(seen.markSeen(new Date(later.getTime() + 1))).toBe(seen);
  });

  it('reads its id, owner and questions', () => {
    const decision = aDecision('01J0DEC0000000000000000009', {
      questions: [aQuestion('text', { recommendation: recommending({ text: 'yes' }) })],
    });

    expect(decision.id).toBe('01J0DEC0000000000000000009');
    expect(decision.userId.value).toBe(anOpening().userId.value);
    expect(decision.questions.map((question) => question.kind)).toEqual(['text']);
  });
});
