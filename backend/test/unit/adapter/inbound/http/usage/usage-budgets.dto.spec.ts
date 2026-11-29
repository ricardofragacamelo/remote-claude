import { describe, expect, it } from 'vitest';

import {
  alertsQuerySchema,
  createBudgetSchema,
  updateBudgetSchema,
} from '@adapter/inbound/http/usage/usage-budgets.dto';

/** The fields a parse refuses, each once. */
function refused(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) {
  return [...new Set((result.error?.issues ?? []).map((issue) => issue.path.join('.')))].sort();
}

/** The bodies of the budgets, checked at the boundary (plan 16, B-24, S-93). */
describe('the budget bodies — plan 16, S-93', () => {
  it('fills the defaults of a budget of the user', () => {
    expect(createBudgetSchema.parse({ scope: 'user', period: 'month', limit: '25' })).toEqual({
      scope: 'user',
      folder: null,
      period: 'month',
      unit: 'usd',
      limit: '25',
      thresholds: [50, 80, 100],
      mode: 'notify',
      push: false,
    });
  });

  it('names every problem at once — S-93', () => {
    const result = createBudgetSchema.safeParse({
      scope: 'folder',
      period: 'day',
      limit: '0',
      thresholds: [0, 101, 7, 7],
    });

    expect(refused(result)).toEqual([
      'folder',
      'limit',
      'thresholds',
      'thresholds.0',
      'thresholds.1',
    ]);
  });

  it.each([
    ['the ceiling of dollars', { limit: '100000' }, true],
    ['a cent above it', { limit: '100000.01' }, false],
    ['the smallest amount', { limit: '0.01' }, true],
    ['three places', { limit: '0.001' }, false],
    ['the ceiling of tokens', { unit: 'tokens', limit: '1000000000000' }, true],
    ['a token above it', { unit: 'tokens', limit: '1000000000001' }, false],
    ['a fraction of a token', { unit: 'tokens', limit: '10.5' }, false],
    ['one threshold of 100', { thresholds: [100] }, true],
    ['no threshold', { thresholds: [] }, false],
    ['eleven thresholds', { thresholds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }, false],
  ])('takes %s or not — S-93', (_case, change, accepted) => {
    const body = { scope: 'user', period: 'day', limit: '10', ...change };

    expect(createBudgetSchema.safeParse(body).success).toBe(accepted);
  });

  it('takes a change of any one field, refuses one of the scope, and checks a limit in its unit', () => {
    expect(updateBudgetSchema.safeParse({}).success).toBe(true);
    expect(updateBudgetSchema.safeParse({ mode: 'block' }).success).toBe(true);
    expect(refused(updateBudgetSchema.safeParse({ unit: 'usd', limit: '0' }))).toEqual(['limit']);
    expect(refused(updateBudgetSchema.safeParse({ unit: 'tokens', limit: '2.5' }))).toEqual([
      'limit',
    ]);
    // A limit is a number of a unit: one without the other would rescale it.
    expect(refused(updateBudgetSchema.safeParse({ unit: 'tokens' }))).toEqual(['limit']);
    expect(refused(updateBudgetSchema.safeParse({ limit: '5' }))).toEqual(['unit']);
    expect(updateBudgetSchema.safeParse({ unit: 'tokens', limit: '5000' }).success).toBe(true);
    expect(updateBudgetSchema.safeParse({ scope: 'folder' }).success).toBe(false);
  });

  it('takes an instant as the since of the alerts, or none', () => {
    expect(alertsQuerySchema.parse({})).toEqual({});
    expect(alertsQuerySchema.safeParse({ since: '2026-11-29T00:00:00Z' }).success).toBe(true);
    expect(alertsQuerySchema.safeParse({ since: 'not a date' }).success).toBe(false);
  });
});
