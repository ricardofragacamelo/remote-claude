import { describe, expect, it } from 'vitest';

import {
  budgetPeriodAt,
  covers,
  crossedThresholds,
  percentSpent,
  refusingBudget,
  sameScope,
  sameValues,
  stateOf,
} from '@domain/usage';
import { aBudget, DOLLAR } from '../../../support/usage/budget-fixtures';

describe('Budget — plan 16, B-23', () => {
  it('counts a spend exactly at the limit as 100 % — S-88', () => {
    expect(crossedThresholds(aBudget(), 9n * DOLLAR, 10n * DOLLAR)).toEqual([100]);
    expect(percentSpent(aBudget(), 10n * DOLLAR)).toBe(100);
  });

  it('crosses 50, 80 and 100 in order when one turn goes from 40 % to 110 % — S-89', () => {
    expect(crossedThresholds(aBudget(), 4n * DOLLAR, 11n * DOLLAR)).toEqual([50, 80, 100]);
    expect(crossedThresholds(aBudget(), 11n * DOLLAR, 12n * DOLLAR)).toEqual([]);
  });

  it('covers a folder and its subfolders by segment, never a sibling with the same prefix — S-90', () => {
    const folder = aBudget({ scope: 'folder', folder: '/a' });

    expect(covers(folder, '/a')).toBe(true);
    expect(covers(folder, '/a/b')).toBe(true);
    expect(covers(folder, '/ab')).toBe(false);
    expect(covers(aBudget({ scope: 'folder', folder: '/a/' }), '/a/b')).toBe(true);
    expect(covers(aBudget(), '/anything')).toBe(true);
  });

  it('starts a daily budget at local midnight and a monthly one on the 1st — S-91', () => {
    const day = budgetPeriodAt(aBudget(), new Date('2026-11-30T02:59:00Z'), 'America/Sao_Paulo');
    const month = budgetPeriodAt(
      aBudget({ period: 'month' }),
      new Date('2026-12-01T03:01:00Z'),
      'America/Sao_Paulo',
    );

    expect(day.start.toISOString()).toBe('2026-11-29T03:00:00.000Z');
    expect(month.start.toISOString()).toBe('2026-12-01T03:00:00.000Z');
  });

  it('refuses only by a blocking budget, only from 100 % — S-92', () => {
    const resetsAt = new Date('2026-11-30T03:00:00Z');

    expect(refusingBudget([{ budget: aBudget(), spent: 20n * DOLLAR, resetsAt }])).toBeNull();
    expect(
      refusingBudget([{ budget: aBudget({ mode: 'block' }), spent: 9n * DOLLAR, resetsAt }]),
    ).toBeNull();
    expect(
      refusingBudget([{ budget: aBudget({ mode: 'block' }), spent: 10n * DOLLAR, resetsAt }])
        ?.budget.id,
    ).toBe('b1');
  });

  it('lets the tightest of several exceeded budgets decide, and names it — S-107', () => {
    const day = new Date('2026-11-30T03:00:00Z');
    const month = new Date('2026-12-01T03:00:00Z');
    const user = {
      budget: aBudget({ id: 'day', mode: 'block' }),
      spent: 12n * DOLLAR,
      resetsAt: day,
    };
    const folder = {
      budget: aBudget({
        id: 'month',
        mode: 'block',
        scope: 'folder',
        folder: '/a',
        period: 'month',
      }),
      spent: 10n * DOLLAR,
      resetsAt: month,
    };
    const twin = {
      budget: aBudget({ id: 'twin', mode: 'block' }),
      spent: 15n * DOLLAR,
      resetsAt: day,
    };

    expect(refusingBudget([user, folder])?.budget.id).toBe('month');
    expect(refusingBudget([user, twin])?.budget.id).toBe('twin');
    expect(refusingBudget([twin, user])?.budget.id).toBe('twin');
  });

  it('says where a budget stands', () => {
    expect(stateOf(aBudget(), 1n * DOLLAR)).toBe('within');
    expect(stateOf(aBudget(), 8n * DOLLAR)).toBe('near');
    expect(stateOf(aBudget(), 10n * DOLLAR)).toBe('exceeded');
    expect(stateOf(aBudget({ thresholds: [100] }), 9n * DOLLAR)).toBe('within');
    expect(percentSpent(aBudget({ limit: 0n }), 1n)).toBe(0);
  });

  it('tells the same budget and the same values', () => {
    const budget = aBudget({ mode: 'block' });

    expect(
      sameScope(budget, { userId: 'auth|alice', scope: 'user', folder: null, period: 'day' }),
    ).toBe(true);
    expect(
      sameScope(budget, { userId: 'auth|alice', scope: 'user', folder: null, period: 'month' }),
    ).toBe(false);
    expect(sameValues(budget, budget)).toBe(true);
    expect(sameValues(budget, { ...budget, thresholds: [50, 80] })).toBe(false);
    expect(sameValues(budget, { ...budget, thresholds: [50, 90, 100] })).toBe(false);
    expect(sameValues(budget, { ...budget, push: true })).toBe(false);
  });
});
