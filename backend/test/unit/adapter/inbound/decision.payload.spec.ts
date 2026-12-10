import { describe, expect, it } from 'vitest';

import { projectedView, viewOf } from '@application/decision';
import { toDecisionPayload } from '@adapter/inbound/decision.payload';
import {
  DECISION_NOW,
  aDecision,
  aPendingPermission,
  aQuestion,
  recommending,
} from '../../../support/builders/decision.builder';

/** The contract's `Decision`, as both edges send it (plan 31, B-02). */
describe('toDecisionPayload', () => {
  it('carries the keys of a decision the backend opened — plan 34, D-41', () => {
    const decision = aDecision(undefined, {
      title: 'workflow.decision.authorizeTitle',
      titleKey: 'workflow.decision.authorizeTitle',
      titleParams: { command: 'npm test' },
    });
    const plain = aDecision();

    expect(toDecisionPayload(viewOf(decision))).toMatchObject({
      titleKey: 'workflow.decision.authorizeTitle',
      titleParams: { command: 'npm test' },
    });
    expect(toDecisionPayload(viewOf(plain)).titleKey).toBeNull();
    expect(toDecisionPayload(viewOf(plain))).not.toHaveProperty('titleParams');
  });

  it('carries a list question and the list approved — plan 34, B-08', () => {
    const decision = aDecision(undefined, {
      questions: [aQuestion('list', { items: ['a', 'b'], itemsMax: 50, itemsNotice: 'tooMany' })],
    }).answer(
      [{ questionId: 'q1', selected: ['approve'], text: null, other: null, items: ['b'] }],
      {
        author: 'user',
        from: 'web',
        deviceId: null,
        at: DECISION_NOW,
      },
    );

    expect(toDecisionPayload(viewOf(decision))).toMatchObject({
      questions: [{ kind: 'list', items: ['a', 'b'], itemsMax: 50, itemsNotice: 'tooMany' }],
      answer: [{ questionId: 'q1', selected: ['approve'], items: ['b'] }],
    });
  });

  it('writes dates as ISO-8601 and leaves out the answer fields nobody gave', () => {
    const decision = aDecision(undefined, {
      sourceRef: { runId: 'r1' },
      deadline: new Date(DECISION_NOW.getTime() + 60_000),
      onDeadline: 'stop',
      questions: [aQuestion('multi', { recommendation: recommending({ options: ['a', 'b'] }) })],
    })
      .markSeen(DECISION_NOW)
      .answer([{ questionId: 'q1', selected: ['a'], text: 'why', other: null }], {
        author: 'user',
        from: 'mobile',
        deviceId: 'dev-1',
        at: DECISION_NOW,
      });

    expect(toDecisionPayload(viewOf(decision))).toMatchObject({
      sourceRef: { runId: 'r1' },
      deadline: '2026-12-06T12:01:00.000Z',
      seenAt: '2026-12-06T12:00:00.000Z',
      answeredAt: '2026-12-06T12:00:00.000Z',
      createdAt: '2026-12-06T12:00:00.000Z',
      questions: [{ recommendation: { options: ['a', 'b'], why: 'the safest' } }],
      answer: [{ questionId: 'q1', selected: ['a'], text: 'why' }],
      request: null,
    });
  });

  it('sends a projected request with its payload, no questions and nulls for the rest', () => {
    const payload = toDecisionPayload(projectedView(aPendingPermission()));

    expect(payload).toMatchObject({
      id: 'permission:request-1',
      sourceRef: null,
      questions: [],
      answer: [],
      seenAt: null,
      answeredAt: null,
      request: { requestId: 'request-1' },
    });
    expect(toDecisionPayload(viewOf(aDecision())).questions[0]?.recommendation).toEqual({
      option: 'b',
      why: 'the safest',
      confidence: 'high',
    });
    expect(
      toDecisionPayload(viewOf(aDecision(undefined, { questions: [aQuestion('text')] })))
        .questions[0]?.recommendation,
    ).toBeNull();
    expect(
      toDecisionPayload(
        viewOf(
          aDecision().answer([{ questionId: 'q1', selected: [], text: null, other: 'mine' }], {
            author: 'user',
            from: 'web',
            deviceId: null,
            at: DECISION_NOW,
          }),
        ),
      ).answer,
    ).toEqual([{ questionId: 'q1', selected: [], other: 'mine' }]);
  });
});
