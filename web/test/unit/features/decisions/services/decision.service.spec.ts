import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  answerDecision,
  answerRecommended,
  fetchDecision,
  fetchOpenDecisions,
  fetchRecentDecisions,
  markDecisionSeen,
  toDecision,
} from '@/features/decisions/services/decision.service';
import { api } from '@/shared/api/api';
import { aDecisionPayload, aProjectedPayload } from '../../../../support/decisions';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the decisions, as the web reads them — B-12', () => {
  it('maps a decision, and a projected request into the session own request', () => {
    const opened = toDecision(aDecisionPayload('d1'));
    const projected = toDecision(aProjectedPayload('r1'));

    expect(opened).toMatchObject({
      id: 'd1',
      blocks: 'run',
      request: null,
      questions: [
        {
          kind: 'single',
          recommendation: { option: 'b', options: [], text: null, confidence: 'high' },
        },
      ],
    });
    expect(projected.request).toMatchObject({
      requestId: 'r1',
      frameId: '',
      interaction: { kind: 'question' },
    });
    expect(projected).toMatchObject({ session: 'ses-1', blocks: 'session' });
  });

  it('reads a kind, a confidence and a blocks it does not know as the safest thing', () => {
    const payload = aDecisionPayload('d1', { blocks: 'galaxy' as never });
    const question = {
      ...payload.questions[0]!,
      kind: 'ranking',
      recommendation: {
        ...payload.questions[0]!.recommendation!,
        confidence: 'sure',
        options: ['a'],
        text: 't',
      },
    };

    expect(toDecision({ ...payload, questions: [question as never] })).toMatchObject({
      blocks: null,
      questions: [
        {
          kind: null,
          recommendation: { confidence: 'low', options: ['a'], text: 't', option: 'b' },
        },
      ],
    });
    expect(
      toDecision({ ...payload, questions: [{ ...question, recommendation: null } as never] })
        .questions[0]?.recommendation,
    ).toBeNull();
    expect(toDecision(aDecisionPayload('d2', { blocks: null })).blocks).toBeNull();
  });

  it('reads the box, a recent page, one decision; answers, marks seen and answers a batch', async () => {
    const get = vi.spyOn(api, 'get').mockImplementation(
      (path: string) =>
        Promise.resolve(
          path.startsWith('/decisions?')
            ? {
                items: [aDecisionPayload('d1')],
                open: 1,
                nextCursor: path.includes('cursor') ? null : 'c2',
              }
            : aDecisionPayload('d1'),
        ) as never,
    );
    const post = vi.spyOn(api, 'post').mockImplementation(
      (path: string) =>
        Promise.resolve(
          path === '/decisions/answer-batch'
            ? {
                outcomes: [
                  { id: 'd1', outcome: 'answered', decision: aDecisionPayload('d1') },
                  { id: 'x', outcome: 'notFound', decision: null },
                ],
              }
            : path.endsWith('/seen')
              ? undefined
              : aDecisionPayload('d1', { status: 'answered' }),
        ) as never,
    );

    expect(await fetchOpenDecisions()).toMatchObject({ open: 1, items: [{ id: 'd1' }] });
    expect(await fetchRecentDecisions(null)).toMatchObject({ nextCursor: 'c2' });
    expect(await fetchRecentDecisions('c2')).toMatchObject({ nextCursor: null });
    expect((await fetchDecision('permission:r 1')).id).toBe('d1');
    expect(
      (
        await answerDecision('d1', [
          { questionId: 'q1', selected: ['b'], text: 'why', other: null, items: null },
          { questionId: 'q2', selected: [], text: null, other: 'mine', items: null },
        ])
      ).status,
    ).toBe('answered');
    await markDecisionSeen('d1');
    expect((await answerRecommended(['d1', 'x'])).map((result) => result.outcome)).toEqual([
      'answered',
      'notFound',
    ]);

    expect(get).toHaveBeenCalledWith('/decisions?status=open');
    expect(get).toHaveBeenCalledWith('/decisions?status=recent&cursor=c2');
    expect(get).toHaveBeenCalledWith('/decisions/permission%3Ar%201');
    expect(post).toHaveBeenCalledWith('/decisions/d1/answer', {
      answers: [
        { questionId: 'q1', selected: ['b'], text: 'why' },
        { questionId: 'q2', selected: [], other: 'mine' },
      ],
    });
    expect(post).toHaveBeenCalledWith('/decisions/d1/seen', {});
    expect(post).toHaveBeenCalledWith('/decisions/answer-batch', { ids: ['d1', 'x'] });
  });

  it('keeps an answer with its text and its free answer, and how and when it ended', () => {
    const decision = toDecision(
      aDecisionPayload('d1', {
        status: 'answered',
        answeredBy: 'deadline',
        answeredFrom: 'mobile',
        answeredAt: '2026-12-06T12:01:00.000Z',
        answer: [{ questionId: 'q1', selected: ['b'], text: 'why', other: 'mine' }],
      }),
    );

    expect(decision).toMatchObject({
      answeredBy: 'deadline',
      answeredFrom: 'mobile',
      answer: [{ questionId: 'q1', selected: ['b'], text: 'why', other: 'mine' }],
    });
    expect(toDecision(aDecisionPayload('d2', { blocks: undefined as never })).blocks).toBeNull();
  });

  it('reads a recommendation with no single option, and an answer with no text nor free answer', () => {
    const base = aDecisionPayload('d1');
    const multi = {
      ...base.questions[0]!,
      kind: 'multi' as const,
      recommendation: { options: ['a', 'b'], why: 'both', confidence: 'medium' as const },
    };
    const decision = toDecision({
      ...base,
      questions: [multi],
      status: 'answered',
      answer: [{ questionId: 'q1', selected: ['a'] }],
    });

    expect(decision.questions[0]?.recommendation).toMatchObject({
      option: null,
      options: ['a', 'b'],
    });
    expect(decision.answer).toEqual([
      { questionId: 'q1', other: null, text: null, selected: ['a'], items: null },
    ]);
  });
});
