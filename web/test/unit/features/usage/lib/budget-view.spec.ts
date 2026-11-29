import { describe, expect, it } from 'vitest';

import {
  amountText,
  budgetName,
  budgetUnit,
  draftOf,
  filterRows,
  NO_BUDGET_FILTERS,
  rowsOf,
  STATE_FILL,
  STATE_LOOK,
  tightest,
} from '@/features/usage/lib/budget-view';
import { translator } from '../../../../support/render';
import { aBudget, aBudgetStatus, aStanding } from '../../../../support/usage';

const en = translator('en') as never;
const pt = translator('pt-BR') as never;

/** The same text with the narrow and the plain no-break spaces of `Intl` read as spaces. */
function spaced(text: string): string {
  return text.replaceAll(' ', ' ').replaceAll(' ', ' ');
}

const daily = aBudget();
const monthly = aBudget({ id: 'bud_2', scope: 'folder', folder: '/srv/app', period: 'month' });

describe('how a budget is shown — plan 16, B-28', () => {
  it('names a budget by its scope and its period, in both languages', () => {
    expect(budgetName(daily, en)).toBe('Daily budget');
    expect(budgetName({ ...daily, period: 'month' }, en)).toBe('Monthly budget');
    expect(budgetName(monthly, en)).toBe('Monthly budget for /srv/app');
    expect(budgetName({ ...monthly, period: 'day' }, pt)).toBe('Orçamento diário de /srv/app');
  });

  it('writes an amount in dollars of the language, or in tokens', () => {
    expect(amountText('8.00', 'usd', 'en', en)).toBe('$8.00');
    expect(spaced(amountText('8.5', 'usd', 'pt-BR', pt))).toBe('US$ 8,50');
    expect(amountText('1500000', 'tokens', 'en', en)).toBe('1,500,000 tokens');
    expect(amountText('nope', 'usd', 'en', en)).toBe('$0.00');
  });

  it('says each state by an icon, a word and a colour token — S-112', () => {
    for (const state of ['within', 'near', 'exceeded'] as const) {
      expect(STATE_LOOK[state].icon).toBeDefined();
      expect(STATE_LOOK[state].tone).toMatch(/^text-/);
      expect(STATE_FILL[state]).toMatch(/^bg-/);
    }
  });

  it('matches each budget to its standing, and none to a budget the standings lack', () => {
    const rows = rowsOf([daily, monthly], aBudgetStatus([aStanding()]));
    expect(rows.map((row) => row.standing?.percent ?? null)).toEqual([80, null]);
    expect(rowsOf([daily], undefined)[0]?.standing).toBeNull();
  });

  it('finds the budget closest to its limit — S-110', () => {
    const rows = rowsOf(
      [daily, monthly],
      aBudgetStatus([
        aStanding(),
        aStanding({ budgetId: 'bud_2', percent: 120, state: 'exceeded' }),
      ]),
    );
    expect(tightest(rows)?.budget.id).toBe('bud_2');
    expect(tightest(rowsOf([daily, monthly], aBudgetStatus([aStanding()])))?.budget.id).toBe(
      'bud_1',
    );
    expect(tightest(rowsOf([daily], undefined))).toBeNull();
    expect(tightest([])).toBeNull();
  });

  it('filters by scope and by state — B-28', () => {
    const rows = rowsOf(
      [daily, monthly],
      aBudgetStatus([aStanding(), aStanding({ budgetId: 'bud_2', state: 'within' })]),
    );
    expect(filterRows(rows, NO_BUDGET_FILTERS)).toHaveLength(2);
    expect(filterRows(rows, { scope: 'folder', state: 'all' }).map((row) => row.budget.id)).toEqual(
      ['bud_2'],
    );
    expect(filterRows(rows, { scope: 'all', state: 'near' }).map((row) => row.budget.id)).toEqual([
      'bud_1',
    ]);
    expect(filterRows(rows, { scope: 'user', state: 'within' })).toEqual([]);
  });

  it('offers dollars when an engine that is on reports a cost, tokens when none does — B-23', () => {
    const usd = { state: 'available', capabilities: { cost: 'usd' } };
    const none = { state: 'available', capabilities: { cost: 'none' } };
    const off = { state: 'unavailable', capabilities: { cost: 'usd' } };
    expect(budgetUnit([])).toBe('usd');
    expect(budgetUnit([usd, none])).toBe('usd');
    expect(budgetUnit([none, off])).toBe('tokens');
    expect(budgetUnit([off])).toBe('usd');
    expect(budgetUnit([{ ...none, state: 'unavailable' }])).toBe('tokens');
  });

  it('keeps every value a budget was created with — what its undo sends again (S-113)', () => {
    expect(draftOf(aBudget({ thresholds: [25, 75], mode: 'block', push: true }))).toEqual({
      scope: 'user',
      folder: null,
      period: 'day',
      unit: 'usd',
      limit: '10.00',
      thresholds: [25, 75],
      mode: 'block',
      push: true,
    });
  });
});
