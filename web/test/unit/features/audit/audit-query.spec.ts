import { describe, expect, it } from 'vitest';

import { decisionChipOf } from '@/features/audit/components/AuditRowParts';
import { filterQuery, timelineQuery } from '@/features/audit/lib/audit-query';
import { anInvocation } from './fixtures';

const NOW = new Date('2026-12-05T12:00:00.000Z');

/** The query a search asks for — plan 14, B-17. */
describe('the query of the trail', () => {
  it('sends every filter under the name the route reads, the period computed once', () => {
    const query = filterQuery(
      {
        session: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
        folder: '/srv/app',
        kind: 'shell',
        tool: 'Bash',
        rule: 'rule_1',
        decision: ['allowed', 'denied'],
        outcome: ['failed'],
        q: 'rm -rf',
        from: '2026-12-01T00:00:00.000Z',
        to: '2026-12-02T00:00:00.000Z',
        preset: 'custom',
      },
      NOW,
    );

    expect(Object.fromEntries(query)).toEqual({
      sessionId: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
      folder: '/srv/app',
      kind: 'shell',
      tool: 'Bash',
      ruleId: 'rule_1',
      decision: 'allowed,denied',
      outcome: 'failed',
      q: 'rm -rf',
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-02T00:00:00.000Z',
    });
  });

  it('adds the types, the sort and the order only when they are not the default — D-11', () => {
    expect(timelineQuery({ types: 'all', sort: 'moment', order: 'desc' }, NOW).has('types')).toBe(
      false,
    );
    expect(
      Object.fromEntries(timelineQuery({ types: 'events', sort: 'duration', order: 'asc' }, NOW)),
    ).toMatchObject({ types: 'events', sort: 'duration', order: 'asc' });
  });
});

/** The chip of a decision — plan 14, B-19. */
describe('the chip of a decision', () => {
  const decided = (decision: Partial<ReturnType<typeof anInvocation>['decision']>) =>
    decisionChipOf({ ...anInvocation().decision, ...decision });

  it('says by whom, or how, it was taken', () => {
    expect(decided({ state: 'allowed', auto: false })).toBe('allowedByYou');
    expect(decided({ state: 'allowed', auto: true, ruleId: 'rule_1' })).toBe('allowedByRule');
    expect(decided({ state: 'allowed', auto: true, ruleId: null })).toBe('allowedAuto');
    expect(decided({ state: 'denied', auto: false })).toBe('denied');
    expect(decided({ state: 'denied', auto: true })).toBe('unanswered');
    expect(decided({ state: 'notAsked' })).toBe('notAsked');
    expect(decided({ state: 'awaiting' })).toBe('awaiting');
  });
});
