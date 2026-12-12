import { describe, expect, it } from 'vitest';

import { compareOpenDecisions, groupOf } from '@domain/decision';
import type { Orderable } from '@domain/decision';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 6, 12, minute));

function item(id: string, fields: Partial<Orderable>): Orderable {
  return { id, blocks: null, deadline: null, createdAt: at(0), ...fields };
}

describe('the order of the box — D-15, D-25', () => {
  it('puts what holds a run first, then the requests by deadline, then items, then the rest', () => {
    const decisions = [
      item('rest', { createdAt: at(1) }),
      item('item-new', { blocks: 'item', createdAt: at(5) }),
      item('request-late', { blocks: 'session', deadline: at(30), createdAt: at(0) }),
      item('item-old', { blocks: 'item', createdAt: at(2) }),
      item('run', { blocks: 'run', createdAt: at(9) }),
      item('request-soon', { blocks: 'session', deadline: at(10), createdAt: at(8) }),
    ];

    expect([...decisions].sort(compareOpenDecisions).map((decision) => decision.id)).toEqual([
      'run',
      'request-soon',
      'request-late',
      'item-old',
      'item-new',
      'rest',
    ]);
  });

  it('breaks ties by age, then by id; a request with no deadline goes last of its group', () => {
    expect(
      [
        item('b', { blocks: 'run' }),
        item('a', { blocks: 'run' }),
        item('r1', { blocks: 'session', deadline: null }),
        item('r2', { blocks: 'session', deadline: at(3) }),
      ]
        .sort(compareOpenDecisions)
        .map((decision) => decision.id),
    ).toEqual(['a', 'b', 'r2', 'r1']);
    expect(groupOf(item('x', {}))).toBe(3);
  });

  it('puts a request a workflow is answering after everything — plan 35, D-06, S-107', () => {
    const decisions = [
      item('handled', {
        blocks: 'session',
        deadline: at(1),
        request: { handledBy: { workflowId: 'w' } },
      }),
      item('rest', { createdAt: at(9) }),
      item('request', { blocks: 'session', deadline: at(30), request: {} }),
    ];

    expect([...decisions].sort(compareOpenDecisions).map((decision) => decision.id)).toEqual([
      'request',
      'rest',
      'handled',
    ]);
    expect(
      groupOf(item('back', { blocks: 'session', request: { handedOver: { reason: 'unsure' } } })),
    ).toBe(1);
  });
});
