import { describe, expect, it } from 'vitest';

import { groupItems } from '@/features/audit/lib/grouping';
import type { TimelineItem } from '@/features/audit/lib/timeline';
import { anInvocation } from './fixtures';

const invocation = (
  id: string,
  overrides: Parameters<typeof anInvocation>[0] = {},
): TimelineItem => ({
  type: 'invocation',
  invocation: anInvocation({ id, ...overrides }),
});
const fact: TimelineItem = {
  type: 'event',
  event: {
    id: 'e1',
    kind: 'device.approved',
    subjectId: 'd',
    subjectLabel: 'Pixel 8',
    details: null,
    at: '2026-12-05T10:00:00Z',
  },
};

/** Grouping — plan 14, B-19, S-81. */
describe('groupItems', () => {
  it('a group that crosses pages stays one group, where its first item was — S-81', () => {
    const page1 = [invocation('a', { sessionId: 'S1' }), invocation('b', { sessionId: 'S2' })];
    const page2 = [invocation('c', { sessionId: 'S1' })];

    const groups = groupItems([...page1, ...page2], 'session');

    expect(groups.map((group) => [group.name, group.items.length])).toEqual([
      ['S1', 2],
      ['S2', 1],
    ]);
  });

  it('groups by turn, folder and kind; the facts of the account in a group of their own', () => {
    const items = [
      invocation('a', { promptId: 'p1' }),
      fact,
      invocation('b', { promptId: null, folder: null, kind: 'search' }),
    ];

    expect(groupItems(items, 'turn').map((group) => group.name)).toEqual(['p1', null, null]);
    expect(groupItems(items, 'folder').map((group) => group.key)).toEqual([
      'f /srv/app',
      'events',
      'f —',
    ]);
    expect(groupItems(items, 'kind').map((group) => group.name)).toEqual(['shell', null, 'search']);
    expect(groupItems(items, 'none')).toHaveLength(1);
  });
});
