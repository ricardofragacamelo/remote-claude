import { describe, expect, it } from 'vitest';

import { grouped, groupOf } from '@/features/decisions/lib/decision-groups';
import { answeredEnd, endOf, refusedEnd } from '@/features/decisions/lib/decision-outcome';
import { toDecision } from '@/features/decisions/services/decision.service';
import { AppError } from '@/shared/api/errors';
import { aDecisionPayload, aProjectedPayload } from '../../../../support/decisions';

describe('the groups of the box — D-15, D-25', () => {
  it('keeps the server order inside each group, and leaves an empty group out', () => {
    const items = [
      toDecision(aDecisionPayload('r1', { blocks: 'run' })),
      toDecision(aProjectedPayload('p1')),
      toDecision(aDecisionPayload('o1', { blocks: null })),
      toDecision(aDecisionPayload('r2', { blocks: 'run' })),
    ];

    expect(
      grouped(items).map((entry) => [entry.group, entry.items.map((item) => item.id)]),
    ).toEqual([
      ['run', ['r1', 'r2']],
      ['session', ['permission:p1']],
      ['other', ['o1']],
    ]);
    expect(groupOf(items[2]!)).toBe('other');
  });
});

describe('how an answer ended — B-14', () => {
  it('reads a 409 as answered by the person, from where and when — D-16, S-76', () => {
    expect(
      refusedEnd(
        new AppError('DECISION_ALREADY_ANSWERED', 'decision.error.alreadyAnswered', 't', {
          answeredFrom: 'mobile',
          answeredAt: '2026-12-06T12:00:10.000Z',
          answeredBy: 'user',
        }),
      ),
    ).toEqual({
      kind: 'answered',
      decision: null,
      from: 'mobile',
      at: '2026-12-06T12:00:10.000Z',
      byDeadline: false,
    });
    expect(
      refusedEnd(
        new AppError('DECISION_ALREADY_ANSWERED', 'k', 't', {
          answeredFrom: 'web',
          answeredBy: 'deadline',
        }),
      ),
    ).toMatchObject({ from: 'web', at: null, byDeadline: true });
    expect(refusedEnd(new AppError('DECISION_ALREADY_ANSWERED', 'k', 't', {}))).toMatchObject({
      from: null,
    });
  });

  it('reads a 410 as gone with the reason, a 422 as invalid, anything else as failed — S-77', () => {
    expect(refusedEnd(new AppError('DECISION_GONE', 'k', 't', { reason: 'expired' }))).toEqual({
      kind: 'gone',
      reason: 'expired',
    });
    expect(refusedEnd(new AppError('DECISION_GONE', 'k', 't'))).toEqual({
      kind: 'gone',
      reason: 'superseded',
    });
    expect(refusedEnd(new AppError('DECISION_ANSWER_INVALID', 'k', 't'))).toEqual({
      kind: 'invalid',
    });
    expect(
      refusedEnd(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't')),
    ).toMatchObject({ kind: 'failed' });
    expect(refusedEnd(new Error('boom'))).toMatchObject({
      kind: 'failed',
      error: { code: 'INTERNAL_ERROR' },
    });
  });

  it('says how a decision read from the server ended — or nothing while it waits', () => {
    const answered = toDecision(
      aDecisionPayload('d1', {
        status: 'answered',
        answeredBy: 'deadline',
        answeredFrom: null,
        answeredAt: '2026-12-06T12:01:00.000Z',
      }),
    );

    expect(endOf(answered)).toEqual(answeredEnd(answered));
    expect(endOf(answered)).toMatchObject({ byDeadline: true });
    expect(endOf(toDecision(aDecisionPayload('d2', { status: 'cancelled' })))).toEqual({
      kind: 'gone',
      reason: 'cancelled',
    });
    expect(endOf(toDecision(aDecisionPayload('d3')))).toBeNull();
  });
});
