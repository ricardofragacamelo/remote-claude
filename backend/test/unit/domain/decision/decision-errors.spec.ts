import { describe, expect, it } from 'vitest';

import {
  DecisionAlreadyAnsweredError,
  DecisionGoneError,
  DecisionNotAnswerableHereError,
  DecisionNotFoundError,
  DecisionNotOwnedError,
  PROJECTED_ANSWER_ROUTE,
} from '@domain/decision';

describe('the errors of the box — D-08', () => {
  it('carries a code, a key and the params a screen needs', () => {
    const answeredAt = new Date('2026-12-06T12:00:10.000Z');

    expect(new DecisionNotFoundError('d1')).toMatchObject({
      code: 'DECISION_NOT_FOUND',
      messageKey: 'decision.error.notFound',
      decisionId: 'd1',
    });
    expect(new DecisionNotOwnedError('d1')).toMatchObject({
      code: 'DECISION_NOT_OWNED',
      messageKey: 'decision.error.notOwned',
    });
    expect(new DecisionGoneError('d1', 'expired')).toMatchObject({
      code: 'DECISION_GONE',
      params: { reason: 'expired' },
    });
    expect(
      new DecisionAlreadyAnsweredError('d1', {
        answeredBy: 'user',
        answeredFrom: 'mobile',
        answeredByDeviceId: 'dev-1',
        answeredAt,
      }),
    ).toMatchObject({
      code: 'DECISION_ALREADY_ANSWERED',
      messageKey: 'decision.error.alreadyAnswered',
      params: {
        answeredBy: 'user',
        answeredFrom: 'mobile',
        answeredByDeviceId: 'dev-1',
        answeredAt: '2026-12-06T12:00:10.000Z',
      },
    });
    expect(new DecisionNotAnswerableHereError('permission:r1')).toMatchObject({
      code: 'DECISION_NOT_ANSWERABLE_HERE',
      messageKey: 'decision.error.notAnswerableHere',
      params: { route: PROJECTED_ANSWER_ROUTE },
      details: [{ field: 'id', rule: 'notAnswerableHere' }],
    });
    expect(PROJECTED_ANSWER_ROUTE).toBe('permission.resolve');
  });
});
