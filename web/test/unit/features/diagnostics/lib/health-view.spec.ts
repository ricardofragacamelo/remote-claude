import { describe, expect, it } from 'vitest';

import {
  groupsOf,
  isProblem,
  mergedItems,
  problemsFirst,
  problemsOf,
  worstOf,
} from '@/features/diagnostics/lib/health-view';
import { anItem } from '../../../../support/health';

describe('the health as the screen draws it — plan 18, B-29', () => {
  it('counts warnings, failures and checks with no answer as problems, nothing else', () => {
    expect(
      ['ok', 'warn', 'fail', 'timeout', 'skipped', 'unknown'].map((status) =>
        isProblem(status as never),
      ),
    ).toEqual([false, true, true, true, false, false]);
    expect(
      problemsOf([
        anItem('a', { status: 'warn' }),
        anItem('b'),
        anItem('c', { status: 'timeout' }),
      ]),
    ).toBe(2);
  });

  it('puts the worst first, keeping the order of the backend among equals — S-110', () => {
    const items = [
      anItem('ok1'),
      anItem('warn1', { status: 'warn' }),
      anItem('skip', { status: 'skipped' }),
      anItem('fail1', { status: 'fail' }),
      anItem('unk', { status: 'unknown' }),
      anItem('time', { status: 'timeout' }),
      anItem('ok2'),
    ];

    expect(problemsFirst(items).map((item) => item.id)).toEqual([
      'fail1',
      'time',
      'warn1',
      'unk',
      'skip',
      'ok1',
      'ok2',
    ]);
  });

  it('groups by category, one group per engine named as GET /engines names it, problems first — S-110', () => {
    const groups = groupsOf(
      [
        anItem('process'),
        anItem('disk', { category: 'resources' }),
        anItem('engine:claude', {
          category: 'engine',
          engine: { id: 'claude', displayName: 'claude' },
        }),
        anItem('engine:other', {
          category: 'engine',
          engine: { id: 'other', displayName: 'Other' },
          status: 'fail',
        }),
        anItem('stray', { category: 'engine' }),
        anItem('identity', { category: 'access' }),
        anItem('database', { category: 'database' }),
        anItem('push', { category: 'mobile' }),
      ],
      new Map([['claude', 'Claude Code']]),
    );

    expect(groups.map((group) => [group.id, group.engine?.displayName ?? null])).toEqual([
      ['engine:other', 'Other'],
      ['server', null],
      ['database', null],
      ['engine:claude', 'Claude Code'],
      ['engine:', ''],
      ['access', null],
      ['mobile', null],
      ['resources', null],
    ]);
  });

  it('puts the answer of one check in place of the old one, and adds one it did not have', () => {
    const merged = mergedItems(
      [anItem('a'), anItem('b', { status: 'fail' })],
      [anItem('b'), anItem('c', { status: 'warn' })],
    );

    expect(merged.map((item) => [item.id, item.status])).toEqual([
      ['a', 'ok'],
      ['b', 'ok'],
      ['c', 'warn'],
    ]);
  });

  it('says the worst of some items, a check with no answer as a failure', () => {
    expect(worstOf([anItem('a')])).toBe('ok');
    expect(worstOf([anItem('a'), anItem('b', { status: 'warn' })])).toBe('warn');
    expect(worstOf([anItem('a', { status: 'timeout' }), anItem('b', { status: 'warn' })])).toBe(
      'fail',
    );
  });
});
