import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchBudgetFacts } from '@/features/audit/services/budget-facts.service';
import { api } from '@/shared/api/api';

function anEvent(kind: string, details: Record<string, unknown> | null, id = 'e1') {
  return {
    id,
    kind,
    subjectId: 'bud_1',
    subjectLabel: 'day',
    details,
    at: '2026-09-26T12:00:00.000Z',
  };
}

describe('the changes to the usage budgets in the trail — plan 16, S-123', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads each change, a dollar limit from billionths, and leaves out what it does not know', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({
      events: [
        anEvent('usage.budgetUpdated', {
          scope: 'folder',
          folder: '/srv/app',
          period: 'month',
          unit: 'usd',
          limitBefore: '10000000000',
          limit: '20500000000',
          mode: 'block',
          push: true,
        }),
        anEvent(
          'usage.budgetCreated',
          {
            scope: 'user',
            folder: null,
            period: 'day',
            unit: 'tokens',
            limitBefore: null,
            limit: '500000',
            mode: 'notify',
          },
          'e2',
        ),
        anEvent('usage.budgetDeleted', null, 'e3'),
        anEvent('usage.somethingElse', {}, 'e4'),
      ],
      nextCursor: 'next',
    });

    const page = await fetchBudgetFacts('cur');

    expect(get).toHaveBeenCalledWith('/audit-events?kind=usage.budget&cursor=cur');
    expect(page.nextCursor).toBe('next');
    expect(page.facts).toEqual([
      {
        id: 'e1',
        act: 'updated',
        scope: 'folder',
        folder: '/srv/app',
        period: 'month',
        unit: 'usd',
        limit: '20.5',
        limitBefore: '10',
        mode: 'block',
        at: '2026-09-26T12:00:00.000Z',
      },
      expect.objectContaining({
        act: 'created',
        unit: 'tokens',
        limit: '500000',
        limitBefore: null,
      }),
      // A fact whose details are gone still says what happened, with what it can.
      expect.objectContaining({
        act: 'deleted',
        scope: 'user',
        period: 'day',
        unit: 'usd',
        mode: 'notify',
        folder: null,
        limit: null,
      }),
    ]);
  });

  it('asks the first page with no cursor', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ events: [], nextCursor: null });

    await expect(fetchBudgetFacts(null)).resolves.toEqual({ facts: [], nextCursor: null });
    expect(get).toHaveBeenCalledWith('/audit-events?kind=usage.budget');
  });
});
