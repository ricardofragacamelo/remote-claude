import { describe, expect, it } from 'vitest';

import {
  changeOf,
  checkForm,
  DEFAULT_THRESHOLDS,
  formOf,
  limitOf,
  previewPercent,
  serverProblems,
  spentOf,
  thresholdsOf,
} from '@/features/usage/lib/budget-form';
import type { BudgetForm } from '@/features/usage/lib/budget-form';
import { aBudget, totalsOf, ZERO } from '../../../../support/usage';

const valid: BudgetForm = { ...formOf(null, 'usd'), limit: '10' };

describe('the form of a budget — plan 16, B-28', () => {
  it('opens a new budget daily, of everything, warning at 50/80/100, without push', () => {
    expect(formOf(null, 'tokens')).toEqual({
      scope: 'user',
      folder: undefined,
      period: 'day',
      unit: 'tokens',
      limit: '',
      thresholds: '50, 80, 100',
      mode: 'notify',
      push: false,
    });
    expect(DEFAULT_THRESHOLDS).toEqual([50, 80, 100]);
  });

  it('opens an existing budget on its own values', () => {
    expect(
      formOf(aBudget({ scope: 'folder', folder: '/srv/a', mode: 'block', push: true }), 'usd'),
    ).toMatchObject({
      scope: 'folder',
      folder: '/srv/a',
      limit: '10.00',
      mode: 'block',
      push: true,
    });
    expect(formOf(aBudget(), 'tokens').folder).toBeUndefined();
  });

  it.each([
    ['10', 'usd', '10'],
    ['10,5', 'usd', '10.5'],
    [' 0.01 ', 'usd', '0.01'],
    ['100000', 'usd', '100000'],
    ['100000.01', 'usd', null],
    ['0', 'usd', null],
    ['1.234', 'usd', null],
    ['-1', 'usd', null],
    ['abc', 'usd', null],
    ['', 'usd', null],
    ['500000', 'tokens', '500000'],
    ['1.5', 'tokens', null],
    ['0', 'tokens', null],
  ] as const)('reads the limit %j in %s as %j — S-93', (text, unit, expected) => {
    expect(limitOf(text, unit)).toBe(expected);
  });

  it.each([
    ['50, 80, 100', [50, 80, 100]],
    ['100 50;80', [50, 80, 100]],
    ['1', [1]],
    ['', null],
    ['0, 50', null],
    ['101', null],
    ['50, 50', null],
    ['5.5', null],
    ['1,2,3,4,5,6,7,8,9,10,11', null],
  ] as const)('reads the thresholds %j as %j — S-93', (text, expected) => {
    expect(thresholdsOf(text)).toEqual(expected);
  });

  it('gives the draft once every field is right', () => {
    expect(checkForm(valid)).toEqual({
      draft: {
        scope: 'user',
        folder: null,
        period: 'day',
        unit: 'usd',
        limit: '10',
        thresholds: [50, 80, 100],
        mode: 'notify',
        push: false,
      },
      problems: {},
    });
    expect(checkForm({ ...valid, scope: 'folder', folder: '/srv/a' }).draft?.folder).toBe('/srv/a');
  });

  it('says every problem at once, each beside its field — S-93', () => {
    expect(
      checkForm({ ...valid, scope: 'folder', folder: undefined, limit: 'x', thresholds: '0' }),
    ).toEqual({
      draft: null,
      problems: {
        folder: 'usage.budgetForm.folderRequired',
        limit: 'usage.budgetForm.limitInvalidUsd',
        thresholds: 'usage.budgetForm.thresholdsInvalid',
      },
    });
    expect(checkForm({ ...valid, unit: 'tokens', limit: '1.5' }).problems).toEqual({
      limit: 'usage.budgetForm.limitInvalidTokens',
    });
    expect(checkForm({ ...valid, thresholds: '' }).draft).toBeNull();
    expect(checkForm({ ...valid, scope: 'folder', folder: undefined }).draft).toBeNull();
  });

  it('sends only what changed, so the trail says what moved', () => {
    const budget = aBudget();
    const same = checkForm(formOf(budget, 'usd')).draft;
    expect(same).not.toBeNull();
    if (same === null) return;

    expect(changeOf(same, budget)).toEqual({});
    expect(changeOf({ ...same, limit: '10' }, budget)).toEqual({});
    expect(changeOf({ ...same, mode: 'block' }, budget)).toEqual({ mode: 'block' });
    // The limit and its unit always travel together — the backend takes neither alone.
    expect(changeOf({ ...same, limit: '20' }, budget)).toEqual({ unit: 'usd', limit: '20' });
    expect(changeOf({ ...same, unit: 'tokens' }, budget)).toEqual({
      unit: 'tokens',
      limit: '10.00',
    });
    expect(
      changeOf(
        { ...same, limit: '20', thresholds: [90], mode: 'block', push: true, unit: 'tokens' },
        budget,
      ),
    ).toEqual({ unit: 'tokens', limit: '20', thresholds: [90], mode: 'block', push: true });
  });

  it('names the fields the server refused, from its details — S-93', () => {
    expect(
      serverProblems([
        { field: 'folder', rule: 'custom' },
        { field: 'limit', rule: 'custom' },
        { field: 'thresholds.1', rule: 'too_big' },
      ]),
    ).toEqual({
      folder: 'usage.budgetForm.folderRequired',
      limit: 'usage.budgetForm.limitRefused',
      thresholds: 'usage.budgetForm.thresholdsInvalid',
    });
    expect(serverProblems([{ field: 'mode', rule: 'x' }])).toEqual({});
  });

  it('previews the percentage, rounded down, once both sides are known — S-114', () => {
    expect(previewPercent(8.5, '10')).toBe(85);
    expect(previewPercent(15, '10')).toBe(150);
    expect(previewPercent(null, '10')).toBeNull();
    expect(previewPercent(1, null)).toBeNull();
  });

  it('reads what a period spent in the unit of the budget', () => {
    expect(spentOf(totalsOf({ costUsd: '2.500000' }), 'usd')).toBe(2.5);
    expect(spentOf(ZERO, 'usd')).toBe(0);
    expect(spentOf(totalsOf(), 'tokens')).toBe(9_700);
  });
});
