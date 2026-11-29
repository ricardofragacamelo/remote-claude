import { describe, expect, it, vi } from 'vitest';

import {
  AdmitTurnUseCase,
  BudgetPeriods,
  BudgetStatusUseCases,
  contributionOf,
  EvaluateBudgetsUseCase,
  ManageBudgetsUseCase,
  RecordTurnUsageUseCase,
} from '@application/usage';
import type { RecordAuditEventUseCase } from '@application/audit';
import {
  UsageAdmissionUnavailableError,
  UsageBudgetConflictError,
  UsageBudgetExceededError,
  UsageBudgetNotFoundError,
  UsageForbiddenError,
} from '@domain/usage';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { aBudget, DOLLAR, stubBudgets } from '../../../support/usage/budget-fixtures';
import { aTurn, stubRepository, totals, usd } from '../../../support/usage/usage-fixtures';

const NOW = new Date('2026-11-29T15:00:00.000Z');

function world(zone: string | null = 'UTC') {
  const budgets = stubBudgets();
  const clock = new FixedClock(NOW);
  const settings = {
    read: vi.fn().mockResolvedValue({ timeZone: zone, rate: null }),
    save: vi.fn(),
  };
  const periods = new BudgetPeriods(budgets, settings, clock);
  const notifier = { notify: vi.fn().mockResolvedValue(undefined) };
  let id = 0;
  const ids = { next: () => `id-${String((id += 1))}` };
  const evaluate = new EvaluateBudgetsUseCase(budgets, periods, notifier, ids, clock);
  const usage = stubRepository();
  usage.record.mockResolvedValue(true);
  const recording = new RecordTurnUsageUseCase(usage, evaluate);
  const admission = new AdmitTurnUseCase(budgets, periods, recording, clock);
  const trail = { execute: vi.fn().mockResolvedValue('event') };
  const folders = {
    resolve: vi.fn().mockImplementation((_user: string, folder: string) => Promise.resolve(folder)),
  };
  const manage = new ManageBudgetsUseCase(
    budgets,
    folders,
    trail as unknown as RecordAuditEventUseCase,
    evaluate,
    periods,
    admission,
    ids,
    clock,
  );
  return {
    budgets,
    periods,
    notifier,
    evaluate,
    recording,
    admission,
    trail,
    folders,
    manage,
    usage,
    clock,
  };
}

const DRAFT = {
  scope: 'user' as const,
  folder: null,
  period: 'day' as const,
  unit: 'usd' as const,
  limit: 10n * DOLLAR,
  thresholds: [50, 80, 100],
  mode: 'block' as const,
  push: true,
};

describe('evaluating the budgets after a turn — plan 16, B-25', () => {
  it('raises each threshold the turn crossed and pushes the new ones — S-89, S-108', async () => {
    const { budgets, recording, notifier } = world();
    budgets.live.mockResolvedValue([aBudget({ push: true })]);
    budgets.spentOf.mockResolvedValue(11n * DOLLAR);

    await recording.execute(aTurn({ cost: usd('7') }));

    expect(budgets.insertAlerts).toHaveBeenCalledWith([
      expect.objectContaining({ threshold: 50 }),
      expect.objectContaining({ threshold: 80 }),
      expect.objectContaining({ threshold: 100 }),
    ]);
    expect(notifier.notify).toHaveBeenCalledTimes(3);
  });

  it('keeps one alert when another session already raised it — S-99', async () => {
    const { budgets, evaluate, notifier } = world();
    budgets.live.mockResolvedValue([aBudget({ push: true })]);
    budgets.spentOf.mockResolvedValue(9n * DOLLAR);
    budgets.insertAlerts.mockResolvedValue([]);

    await expect(evaluate.afterTurn(aTurn({ cost: usd('2') }))).resolves.toEqual([]);
    expect(notifier.notify).not.toHaveBeenCalled();
  });

  it('weighs nothing for a turn already recorded, or of a folder no budget covers — S-27', async () => {
    const { budgets, recording, usage, evaluate } = world();
    usage.record.mockResolvedValue(false);
    await recording.execute(aTurn());
    expect(budgets.live).not.toHaveBeenCalled();

    budgets.live.mockResolvedValue([aBudget({ scope: 'folder', folder: '/other' })]);
    await expect(evaluate.afterTurn(aTurn())).resolves.toEqual([]);
  });

  it('counts dollars of known cost, or every token', () => {
    const turn = aTurn({ cost: null });
    expect(contributionOf(aBudget(), turn)).toBe(0n);
    expect(contributionOf(aBudget({ unit: 'tokens' }), turn)).toBe(30n);
  });

  it('weighs from zero when the spend read is below the turn itself — S-88', async () => {
    const { budgets, evaluate } = world();
    budgets.live.mockResolvedValue([aBudget({ thresholds: [10, 30] })]);
    budgets.spentOf.mockResolvedValue(3n * DOLLAR);

    const raised = await evaluate.afterTurn(aTurn({ cost: usd('5') }));

    expect(raised.map((alert) => alert.threshold)).toEqual([10, 30]);
  });

  it('does not push an alert of a budget without push', async () => {
    const { budgets, evaluate, notifier } = world();
    budgets.live.mockResolvedValue([aBudget()]);
    budgets.spentOf.mockResolvedValue(5n * DOLLAR);

    await evaluate.afterTurn(aTurn({ cost: usd('5') }));
    expect(notifier.notify).not.toHaveBeenCalled();
  });
});

describe('admitting a turn — plan 16, B-26', () => {
  it('lets anybody without a blocking budget through, without asking the database', async () => {
    const { admission, budgets } = world();
    await admission.admit('auth|alice', '/srv/app');
    expect(budgets.live).not.toHaveBeenCalled();
  });

  it('refuses from 100 % of a blocking budget, with the wait until it turns — S-101', async () => {
    const { admission, budgets } = world();
    budgets.blockingOwners.mockResolvedValue(['auth|alice']);
    await admission.load();
    budgets.live.mockResolvedValue([aBudget({ mode: 'block' })]);
    budgets.spentOf.mockResolvedValue(10n * DOLLAR);

    const refusal = await admission
      .admit('auth|alice', '/srv/app')
      .catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(UsageBudgetExceededError);
    expect((refusal as UsageBudgetExceededError).params).toMatchObject({
      limit: '10.00',
      spent: '10.00',
      retryAfterSeconds: 9 * 3600,
    });
  });

  it('says a token budget in tokens', async () => {
    const { admission, budgets } = world();
    admission.changed('auth|alice', [aBudget({ mode: 'block', unit: 'tokens', limit: 100n })]);
    budgets.live.mockResolvedValue([aBudget({ mode: 'block', unit: 'tokens', limit: 100n })]);
    budgets.spentOf.mockResolvedValue(150n);

    await expect(admission.admit('auth|alice', '/srv/app')).rejects.toMatchObject({
      params: expect.objectContaining({ limit: '100', spent: '150', unit: 'tokens' }),
    });
  });

  it('blocks only the folder of a folder budget and its subfolders — S-106', async () => {
    const { admission, budgets } = world();
    const folder = aBudget({ mode: 'block', scope: 'folder', folder: '/a' });
    admission.changed('auth|alice', [folder]);
    budgets.live.mockResolvedValue([folder]);
    budgets.spentOf.mockResolvedValue(10n * DOLLAR);

    await expect(admission.admit('auth|alice', '/a/b')).rejects.toBeInstanceOf(
      UsageBudgetExceededError,
    );
    await expect(admission.admit('auth|alice', '/ab')).resolves.toBeUndefined();
  });

  it('fails closed for a person with a blocking budget when the database cannot answer — S-104', async () => {
    const { admission, budgets } = world();
    admission.changed('auth|alice', [aBudget({ mode: 'block' })]);
    budgets.live.mockRejectedValue(new Error('database down'));

    await expect(admission.admit('auth|alice', '/srv/app')).rejects.toBeInstanceOf(
      UsageAdmissionUnavailableError,
    );
    expect(admission.hasBlocking('auth|alice')).toBe(true);
  });

  it('lets the next prompt through once the budget is only a warning — S-105', async () => {
    const { admission } = world();
    admission.changed('auth|alice', [aBudget({ mode: 'block' })]);
    admission.changed('auth|alice', [aBudget({ mode: 'notify' })]);
    expect(admission.hasBlocking('auth|alice')).toBe(false);
  });
});

describe('managing budgets — plan 16, B-24', () => {
  it('writes the trail before the budget, and refuses the budget when the trail fails — S-98', async () => {
    const { manage, trail, budgets } = world();
    trail.execute.mockRejectedValueOnce(new Error('trail down'));

    await expect(manage.create('auth|alice', DRAFT)).rejects.toThrow('trail down');
    expect(budgets.insert).not.toHaveBeenCalled();

    await manage.create('auth|alice', DRAFT);
    expect(trail.execute).toHaveBeenLastCalledWith(
      expect.objectContaining({
        kind: 'usage.budgetCreated',
        details: expect.objectContaining({ limit: '10000000000' }),
      }),
    );
  });

  it('answers the existing budget for the same values, and a conflict for others — S-95', async () => {
    const { manage, budgets } = world();
    const existing = aBudget({ mode: 'block', push: true });
    budgets.liveOfScope.mockResolvedValue(existing);

    await expect(manage.create('auth|alice', DRAFT)).resolves.toBe(existing);
    await expect(manage.create('auth|alice', { ...DRAFT, limit: DOLLAR })).rejects.toBeInstanceOf(
      UsageBudgetConflictError,
    );
  });

  it('resolves the folder of a folder budget through the workspace — S-94', async () => {
    const { manage, folders } = world();
    await manage.create('auth|alice', { ...DRAFT, scope: 'folder', folder: '/srv/app' });
    expect(folders.resolve).toHaveBeenCalledWith('auth|alice', '/srv/app');
  });

  it('refuses a budget of somebody else and an unknown one — S-96', async () => {
    const { manage, budgets } = world();
    budgets.find.mockResolvedValueOnce(aBudget({ userId: 'auth|bob' }));
    await expect(manage.update('auth|alice', 'b1', { limit: DOLLAR })).rejects.toBeInstanceOf(
      UsageForbiddenError,
    );
    await expect(manage.delete('auth|alice', 'b9')).rejects.toBeInstanceOf(
      UsageBudgetNotFoundError,
    );
    budgets.find.mockResolvedValueOnce(aBudget({ deletedAt: NOW }));
    await expect(manage.update('auth|alice', 'b1', { limit: DOLLAR })).rejects.toBeInstanceOf(
      UsageBudgetNotFoundError,
    );
  });

  it('deletes softly, and a second delete answers the same deleted budget — S-97', async () => {
    const { manage, budgets, trail } = world();
    budgets.find.mockResolvedValueOnce(aBudget());
    const deleted = await manage.delete('auth|alice', 'b1');
    expect(deleted.deletedAt).toEqual(NOW);

    budgets.find.mockResolvedValueOnce(deleted);
    await expect(manage.delete('auth|alice', 'b1')).resolves.toBe(deleted);
    expect(trail.execute).toHaveBeenCalledTimes(1);
  });

  it('raises the alert at once when the limit drops below what is spent — S-100', async () => {
    const { manage, budgets } = world();
    budgets.find.mockResolvedValue(aBudget());
    budgets.spentOf.mockResolvedValue(6n * DOLLAR);

    await manage.update('auth|alice', 'b1', { limit: 5n * DOLLAR });

    expect(budgets.insertAlerts).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ threshold: 100 })]),
    );
  });

  it('lists the live budgets', async () => {
    const { manage, budgets } = world();
    budgets.live.mockResolvedValue([aBudget()]);
    await expect(manage.list('auth|alice')).resolves.toHaveLength(1);
  });
});

describe('the standing of the budgets and their alerts — plan 16, B-25, B-27', () => {
  function status() {
    const w = world('America/Sao_Paulo');
    return { ...w, status: new BudgetStatusUseCases(w.budgets, w.usage, w.periods, w.clock) };
  }

  it('says what was spent today and where each budget stands — S-110', async () => {
    const { status: use, budgets, usage } = status();
    budgets.live.mockResolvedValue([aBudget()]);
    budgets.spentOf.mockResolvedValue(8n * DOLLAR);
    usage.totals.mockResolvedValue(totals(3, '8'));

    const standing = await use.status('auth|alice');

    expect(standing.todayCost.toDecimal(0)).toBe('8');
    expect(standing.budgets[0]).toMatchObject({ percent: 80, state: 'near' });
    expect(standing.budgets[0]?.resetsAt.toISOString()).toBe('2026-11-30T03:00:00.000Z');
  });

  it('lists alerts with their budget, and marks one seen once for every device — S-109', async () => {
    const { status: use, budgets } = status();
    const alert = {
      id: 'a1',
      budgetId: 'b1',
      userId: 'auth|alice',
      periodStart: NOW,
      threshold: 80,
      spent: 8n,
      limit: 10n,
      createdAt: NOW,
      seenAt: null,
    };
    budgets.alertsOf.mockResolvedValue([alert, { ...alert, id: 'a2', budgetId: 'gone' }]);
    budgets.find.mockImplementation((id: string) =>
      Promise.resolve(id === 'b1' ? aBudget() : null),
    );
    budgets.markSeen.mockResolvedValueOnce({ ...alert, seenAt: NOW }).mockResolvedValueOnce(null);

    await expect(use.alerts('auth|alice', null)).resolves.toHaveLength(1);
    await expect(use.seen('auth|alice', 'a1')).resolves.toMatchObject({ alert: { seenAt: NOW } });
    await expect(use.seen('auth|alice', 'a9')).resolves.toBeNull();
  });
});
