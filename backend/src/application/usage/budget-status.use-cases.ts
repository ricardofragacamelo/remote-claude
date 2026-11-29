import { percentSpent, stateOf, UsdAmount } from '@domain/usage';
import type { Budget, BudgetState } from '@domain/usage';
import type { Clock } from '@domain/shared';
import { localDateOf } from '@domain/usage';
import type { BudgetPeriods } from './budget-periods';
import type { BudgetAlert, BudgetRepository } from './ports/budget-repository.port';
import type { UsageRepository } from './ports/usage-repository.port';
import { daysPeriod } from './usage-period';

/** Where one budget stands in its current period. */
export interface BudgetStanding {
  readonly budget: Budget;
  readonly periodStart: Date;
  readonly resetsAt: Date;
  readonly spent: bigint;
  readonly percent: number;
  readonly state: BudgetState;
}

/** What the status bar and the budgets tab read (plan 16, B-27, B-28). */
export interface BudgetStatus {
  readonly todayCost: UsdAmount;
  readonly budgets: readonly BudgetStanding[];
}

/** An alert with the budget it is of. */
export interface AlertView {
  readonly alert: BudgetAlert;
  readonly budget: Budget;
}

/** The most alerts a page carries. */
export const ALERTS_PAGE = 100;

/**
 * The standing of the caller's budgets, and their alerts (plan 16, B-25, B-27): what was spent today
 * and where each live budget is in its period; the alerts since an instant, with seen being the
 * owner's on every device (S-109).
 */
export class BudgetStatusUseCases {
  constructor(
    private readonly budgets: BudgetRepository,
    private readonly usage: UsageRepository,
    private readonly periods: BudgetPeriods,
    private readonly clock: Clock,
  ) {}

  async status(userId: string): Promise<BudgetStatus> {
    const timeZone = await this.periods.zoneOf(userId);
    const today = localDateOf(this.clock.now(), timeZone);
    const day = daysPeriod(today, today, timeZone);
    const live = await this.budgets.live(userId);
    const [totals, weighed] = await Promise.all([
      this.usage.totals({
        userId,
        from: day.from,
        to: day.to,
        models: [],
        folder: null,
        recordedUpTo: null,
      }),
      this.periods.weigh(live, timeZone),
    ]);

    return {
      todayCost: totals.cost,
      budgets: weighed.map(({ budget, spent, resetsAt }) => ({
        budget,
        periodStart: this.periods.periodOf(budget, timeZone).start,
        resetsAt,
        spent,
        percent: percentSpent(budget, spent),
        state: stateOf(budget, spent),
      })),
    };
  }

  /** [userId]'s alerts since [since], newest first, each with its budget. */
  async alerts(userId: string, since: Date | null): Promise<readonly AlertView[]> {
    const alerts = await this.budgets.alertsOf(userId, since, ALERTS_PAGE);
    const views: AlertView[] = [];
    for (const alert of alerts) {
      const budget = await this.budgets.find(alert.budgetId);
      if (budget !== null) {
        views.push({ alert, budget });
      }
    }
    return views;
  }

  /** Marks an alert seen — idempotent; `null` when it is not one of the caller's. */
  async seen(userId: string, alertId: string): Promise<AlertView | null> {
    const alert = await this.budgets.markSeen(userId, alertId, this.clock.now());
    const budget = alert === null ? null : await this.budgets.find(alert.budgetId);
    return alert === null || budget === null ? null : { alert, budget };
  }
}
