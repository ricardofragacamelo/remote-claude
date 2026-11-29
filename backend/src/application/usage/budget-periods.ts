import { budgetPeriodAt } from '@domain/usage';
import type { Budget, Period, WeighedBudget } from '@domain/usage';
import type { Clock } from '@domain/shared';
import type { BudgetRepository } from './ports/budget-repository.port';
import type { UsageSettingsRepository } from './ports/usage-settings.port';
import { FALLBACK_TIME_ZONE } from './usage-period';

/**
 * The current period of a user's budgets, and what each one spent in it — shared by the evaluation,
 * the admission and the status, so the three always cut the period in the same zone (D-05).
 */
export class BudgetPeriods {
  constructor(
    private readonly budgets: BudgetRepository,
    private readonly settings: UsageSettingsRepository,
    private readonly clock: Clock,
  ) {}

  /** The zone [userId]'s budget periods are cut in: their own, or UTC. */
  async zoneOf(userId: string): Promise<string> {
    return (await this.settings.read(userId)).timeZone ?? FALLBACK_TIME_ZONE;
  }

  /** [budget]'s period at [instant] (now by default), in [timeZone]. */
  periodOf(budget: Budget, timeZone: string, instant: Date = this.clock.now()): Period {
    return budgetPeriodAt(budget, instant, timeZone);
  }

  /** Each of [budgets] with what it spent in its current period and when that period turns. */
  async weigh(budgets: readonly Budget[], timeZone: string): Promise<WeighedBudget[]> {
    return Promise.all(
      budgets.map(async (budget) => {
        const period = this.periodOf(budget, timeZone);
        return { budget, spent: await this.budgets.spentOf(budget, period), resetsAt: period.end };
      }),
    );
  }
}
