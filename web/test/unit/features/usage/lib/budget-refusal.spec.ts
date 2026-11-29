import { describe, expect, it } from 'vitest';

import { refusalOf, USAGE_BUDGET_EXCEEDED } from '@/features/usage/lib/budget-refusal';

const params = {
  budgetId: 'bud_1',
  scope: 'folder',
  folder: '/srv/app',
  period: 'day',
  unit: 'usd',
  limit: '10.00',
  spent: '10.40',
  resetsAt: '2026-09-27T03:00:00.000Z',
  retryAfterSeconds: 3600,
};

describe('a refusal by budget, read from its params — plan 16, B-27, S-111', () => {
  it('reads which budget, how much of what, and until when', () => {
    expect(USAGE_BUDGET_EXCEEDED).toBe('USAGE_BUDGET_EXCEEDED');
    expect(refusalOf(params)).toEqual({
      budget: { scope: 'folder', folder: '/srv/app', period: 'day', unit: 'usd' },
      spent: '10.40',
      limit: '10.00',
      resetsAt: '2026-09-27T03:00:00.000Z',
    });
    expect(refusalOf({ ...params, scope: 'user', folder: undefined })?.budget.folder).toBeNull();
  });

  it.each(['scope', 'period', 'unit', 'spent', 'limit', 'resetsAt'])(
    'knows nothing of a refusal without a valid %s',
    (field) => {
      expect(refusalOf({ ...params, [field]: 7 })).toBeNull();
      expect(refusalOf({ ...params, [field]: '' })).toBeNull();
    },
  );
});
