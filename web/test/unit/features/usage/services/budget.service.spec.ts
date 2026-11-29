import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createBudget,
  deleteBudget,
  fetchBudgetAlerts,
  fetchBudgets,
  fetchBudgetStatus,
  markAlertSeen,
  updateBudget,
} from '@/features/usage/services/budget.service';
import { draftOf } from '@/features/usage/lib/budget-view';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { aBudget, aBudgetStatus, anAlert } from '../../../../support/usage';

describe('the budget service — plan 16, B-24, B-25', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads the budgets, their standings and the alerts since an instant', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValueOnce({ budgets: [aBudget()] })
      .mockResolvedValueOnce(aBudgetStatus())
      .mockResolvedValueOnce({ alerts: [anAlert()] });

    await expect(fetchBudgets()).resolves.toEqual([aBudget()]);
    await expect(fetchBudgetStatus()).resolves.toEqual(aBudgetStatus());
    await expect(fetchBudgetAlerts('2026-09-01T00:00:00.000Z')).resolves.toEqual([anAlert()]);
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/usage/budgets',
      '/usage/budgets/status',
      '/usage/alerts?since=2026-09-01T00%3A00%3A00.000Z',
    ]);
  });

  it('creates, changes and deletes a budget, the id escaped', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(aBudget());
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(aBudget({ limit: '20.00' }));
    const remove = vi
      .spyOn(api, 'delete')
      .mockResolvedValue(aBudget({ deletedAt: '2026-09-26T12:00:00.000Z' }));

    await createBudget(draftOf(aBudget()));
    await updateBudget('b/1', { limit: '20.00' });
    await expect(deleteBudget('b 1')).resolves.toMatchObject({ deletedAt: expect.any(String) });

    expect(post).toHaveBeenCalledWith('/usage/budgets', draftOf(aBudget()));
    expect(patch).toHaveBeenCalledWith('/usage/budgets/b%2F1', { limit: '20.00' });
    expect(remove).toHaveBeenCalledWith('/usage/budgets/b%201');
  });

  it('marks an alert seen', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue(anAlert({ seenAt: '2026-09-26T16:00:00.000Z' }));

    await expect(markAlertSeen('alert/1')).resolves.toMatchObject({ seenAt: expect.any(String) });
    expect(post).toHaveBeenCalledWith('/usage/alerts/alert%2F1/seen', {});
  });

  it('turns an answer of another shape into the unexpected error', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ nope: true });
    vi.spyOn(api, 'post').mockResolvedValue({ nope: true });

    await expect(fetchBudgets()).rejects.toBeInstanceOf(AppError);
    await expect(fetchBudgetStatus()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
    await expect(fetchBudgetAlerts('x')).rejects.toMatchObject({ traceId: 'usage-alerts-shape' });
    await expect(createBudget(draftOf(aBudget()))).rejects.toMatchObject({
      traceId: 'usage-budget-shape',
    });
    await expect(markAlertSeen('a')).rejects.toMatchObject({ traceId: 'usage-alert-shape' });
  });
});
