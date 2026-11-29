import { describe, expect, it, vi } from 'vitest';

import {
  budgetPayload,
  UsageBudgetsController,
} from '@adapter/inbound/http/usage/usage-budgets.controller';
import type { CreateBudgetBody } from '@adapter/inbound/http/usage/usage-budgets.dto';
import type { BudgetStatusUseCases, ManageBudgetsUseCase } from '@application/usage';
import { UserId } from '@domain/auth';
import { UsageNotFoundError, UsdAmount } from '@domain/usage';
import type { Budget } from '@domain/usage';
import { aBudget, DOLLAR } from '../../../../../support/usage/budget-fixtures';

const USER = UserId.create('auth|alice');

const ALERT = {
  id: 'alert-1',
  budgetId: 'b1',
  userId: 'auth|alice',
  periodStart: new Date('2026-11-29T00:00:00.000Z'),
  threshold: 80,
  spent: 8_125_000_000n,
  limit: 10n * DOLLAR,
  createdAt: new Date('2026-11-29T12:00:00.000Z'),
  seenAt: null,
};

function aController() {
  const budgets = {
    list: vi.fn().mockResolvedValue([aBudget()]),
    create: vi.fn((_userId: string, draft: Partial<Budget>) =>
      Promise.resolve(aBudget({ ...draft })),
    ),
    update: vi.fn((_userId: string, _id: string, change: Partial<Budget>) =>
      Promise.resolve(aBudget({ ...change })),
    ),
    delete: vi.fn().mockResolvedValue(aBudget({ deletedAt: new Date('2026-11-29T13:00:00.000Z') })),
  };
  const status = {
    status: vi.fn().mockResolvedValue({
      todayCost: UsdAmount.fromNanos(1_500_000_000n),
      budgets: [
        {
          budget: aBudget({ unit: 'tokens', limit: 100n }),
          periodStart: new Date('2026-11-29T00:00:00.000Z'),
          resetsAt: new Date('2026-11-30T00:00:00.000Z'),
          spent: 50n,
          percent: 50,
          state: 'within',
        },
      ],
    }),
    alerts: vi.fn().mockResolvedValue([{ alert: ALERT, budget: aBudget() }]),
    seen: vi.fn().mockResolvedValue(null),
  };
  return {
    budgets,
    status,
    controller: new UsageBudgetsController(
      budgets as unknown as ManageBudgetsUseCase,
      status as unknown as BudgetStatusUseCases,
    ),
  };
}

/** The routes of the budgets, below the guard and the pipes (plan 16, B-24, B-25, B-27). */
describe('UsageBudgetsController — plan 16, B-24', () => {
  it('says a dollar limit with two places and a token limit whole, and never a negative', () => {
    expect(budgetPayload(aBudget({ limit: 12_345_000_000n })).limit).toBe('12.35');
    expect(budgetPayload(aBudget({ unit: 'tokens', limit: 2_500n })).limit).toBe('2500');
    expect(budgetPayload(aBudget({ limit: -1n })).limit).toBe('0.00');
    expect(budgetPayload(aBudget()).deletedAt).toBeNull();
  });

  it('creates from dollars or tokens as typed, and reads an amount it cannot parse as zero', async () => {
    const { controller, budgets } = aController();
    const body: Omit<CreateBudgetBody, 'unit' | 'limit'> = {
      scope: 'user',
      folder: null,
      period: 'day',
      thresholds: [50],
      mode: 'notify',
      push: false,
    };

    await controller.create({ ...body, unit: 'usd', limit: '12.5' }, USER);
    await controller.create({ ...body, unit: 'tokens', limit: '7000' }, USER);
    await controller.create({ ...body, unit: 'usd', limit: 'twelve' }, USER);

    expect(budgets.create.mock.calls.map(([, draft]) => draft.limit)).toEqual([
      12_500_000_000n,
      7_000n,
      0n,
    ]);
  });

  it('changes the limit in the unit sent with it, and leaves an absent limit alone', async () => {
    const { controller, budgets } = aController();

    await controller.update('b1', { limit: '3', unit: 'tokens' }, USER);
    await controller.update('b1', { limit: '3' }, USER);
    await controller.update('b1', { push: true }, USER);

    expect(budgets.update.mock.calls.map(([, , change]) => change)).toEqual([
      { unit: 'tokens', limit: 3n },
      { limit: 3n * DOLLAR },
      { push: true },
    ]);
  });

  it('lists, deletes and says where each budget stands', async () => {
    const { controller } = aController();

    expect((await controller.list(USER)).budgets).toHaveLength(1);
    expect((await controller.delete('b1', USER)).deletedAt).toBe('2026-11-29T13:00:00.000Z');
    expect(await controller.standing(USER)).toEqual({
      todayCostUsd: '1.500000',
      budgets: [
        {
          budgetId: 'b1',
          periodStart: '2026-11-29T00:00:00.000Z',
          resetsAt: '2026-11-30T00:00:00.000Z',
          spent: '50',
          percent: 50,
          state: 'within',
        },
      ],
    });
  });

  it('lists the alerts since an instant, or all of them', async () => {
    const { controller, status } = aController();

    const all = await controller.alerts({}, USER);
    await controller.alerts({ since: '2026-11-29T10:00:00.000Z' }, USER);

    expect(status.alerts.mock.calls.map(([, since]) => since)).toEqual([
      null,
      new Date('2026-11-29T10:00:00.000Z'),
    ]);
    expect(all.alerts[0]).toMatchObject({ id: 'alert-1', spent: '8.13', limit: '10.00' });
  });

  it('marks an alert seen, and says one that is not the caller’s is not found — S-109', async () => {
    const { controller, status } = aController();

    await expect(controller.seen('alert-1', USER)).rejects.toBeInstanceOf(UsageNotFoundError);

    const seenAt = new Date('2026-11-29T14:00:00.000Z');
    status.seen.mockResolvedValue({ alert: { ...ALERT, seenAt }, budget: aBudget() });
    expect((await controller.seen('alert-1', USER)).seenAt).toBe(seenAt.toISOString());
  });
});
