import { covers, crossedThresholds, totalTokens } from '@domain/usage';
import type { Budget, Period, UsageTurn } from '@domain/usage';
import type { Clock, IdGenerator } from '@domain/shared';
import type { BudgetPeriods } from './budget-periods';
import type {
  BudgetAlert,
  BudgetAlertNotifier,
  BudgetRepository,
} from './ports/budget-repository.port';

/** What raising the alerts of a budget needs — shared by the evaluation and by an edit (S-100). */
export interface BudgetAlertsRaiser {
  raise(
    budget: Budget,
    period: Period,
    before: bigint,
    after: bigint,
  ): Promise<readonly BudgetAlert[]>;
}

/** What one turn adds to a budget, in its units: nano-dollars of known cost, or every token. */
export function contributionOf(budget: Budget, turn: UsageTurn): bigint {
  if (budget.unit === 'usd') {
    return turn.cost?.nanos ?? 0n;
  }
  return BigInt(turn.models.reduce((sum, model) => sum + totalTokens(model.tokens), 0));
}

/**
 * Weighs the caller's budgets after each recorded turn (plan 16, B-25): every live budget whose
 * folder covers the turn's is summed for its current period, and each threshold the turn crossed
 * becomes an alert — once per budget, period and threshold, whoever crossed it: two sessions crossing
 * together leave one alert, because the database keeps one (S-99). A new alert of a budget with push
 * on goes to the owner's phones (S-108). A turn delivered twice is not weighed twice: it is weighed
 * only when it was written (S-27).
 */
export class EvaluateBudgetsUseCase implements BudgetAlertsRaiser {
  constructor(
    private readonly budgets: BudgetRepository,
    private readonly periods: BudgetPeriods,
    private readonly notifier: BudgetAlertNotifier,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** @returns the alerts the turn raised */
  async afterTurn(turn: UsageTurn): Promise<readonly BudgetAlert[]> {
    const live = (await this.budgets.live(turn.userId)).filter((budget) =>
      covers(budget, turn.workspacePath),
    );
    if (live.length === 0) {
      return [];
    }

    const timeZone = await this.periods.zoneOf(turn.userId);
    const raised: BudgetAlert[] = [];

    for (const budget of live) {
      const period = this.periods.periodOf(budget, timeZone, turn.completedAt);
      const after = await this.budgets.spentOf(budget, period);
      const before = after - contributionOf(budget, turn);
      raised.push(...(await this.raise(budget, period, before < 0n ? 0n : before, after)));
    }

    return raised;
  }

  async raise(
    budget: Budget,
    period: Period,
    before: bigint,
    after: bigint,
  ): Promise<readonly BudgetAlert[]> {
    const crossed = crossedThresholds(budget, before, after);
    if (crossed.length === 0) {
      return [];
    }

    const now = this.clock.now();
    const kept = await this.budgets.insertAlerts(
      crossed.map((threshold) => ({
        id: this.ids.next(),
        budgetId: budget.id,
        userId: budget.userId,
        periodStart: period.start,
        threshold,
        spent: after,
        limit: budget.limit,
        createdAt: now,
        seenAt: null,
      })),
    );

    if (budget.push) {
      for (const alert of kept) {
        await this.notifier.notify(alert, budget);
      }
    }

    return kept;
  }
}
