import {
  budgetAmountText,
  budgetTarget,
  covers,
  refusingBudget,
  UsageAdmissionUnavailableError,
  UsageBudgetExceededError,
} from '@domain/usage';
import type { Budget } from '@domain/usage';
import type { Clock } from '@domain/shared';
import type { BudgetPeriods } from './budget-periods';
import type { BlockingBudgetsIndex } from './manage-budgets.use-case';
import type { BudgetRepository } from './ports/budget-repository.port';
import type { RecordTurnUsageUseCase } from './record-turn-usage.use-case';

/**
 * Whether a new turn may enter (plan 16, B-26, D-12) — asked before a prompt reaches the engine and
 * before a session is spawned.
 *
 * It waits for the writes of usage in flight for the caller (D-21), then weighs only the **blocking**
 * budgets that cover the folder: a budget that only warns never refuses, and a turn already accepted
 * runs — this is asked of what arrives next. The users with a blocking budget are kept in memory
 * (loaded at boot, told of every change), so a database that cannot answer refuses a person who asked
 * to be blocked (`SERVICE_UNAVAILABLE`) and lets everybody else through with a warning (S-104).
 */
export class AdmitTurnUseCase implements BlockingBudgetsIndex {
  private readonly blocking = new Set<string>();

  constructor(
    private readonly budgets: BudgetRepository,
    private readonly periods: BudgetPeriods,
    private readonly recording: RecordTurnUsageUseCase,
    private readonly clock: Clock,
  ) {}

  /** Loads who has a blocking budget. Rejects when the database cannot say — the boot logs it. */
  async load(): Promise<void> {
    for (const owner of await this.budgets.blockingOwners()) {
      this.blocking.add(owner);
    }
  }

  changed(userId: string, live: readonly Budget[]): void {
    if (live.some((budget) => budget.mode === 'block')) {
      this.blocking.add(userId);
    } else {
      this.blocking.delete(userId);
    }
  }

  /**
   * @throws {UsageBudgetExceededError} a blocking budget covering [folder] is at 100 % (S-101)
   * @throws {UsageAdmissionUnavailableError} it could not be weighed, and the caller has one (S-104)
   */
  async admit(userId: string, folder: string): Promise<void> {
    if (!this.blocking.has(userId)) {
      return;
    }

    try {
      await this.recording.settled(userId);
      const live = await this.budgets.live(userId);
      const blocking = live.filter((budget) => budget.mode === 'block' && covers(budget, folder));
      const refusing = refusingBudget(
        await this.periods.weigh(blocking, await this.periods.zoneOf(userId)),
      );

      if (refusing !== null) {
        throw this.refusalOf(refusing.budget, refusing.spent, refusing.resetsAt);
      }
    } catch (error) {
      // A refusal is the answer; anything else is a database that could not say — closed (S-104).
      throw error instanceof UsageBudgetExceededError
        ? error
        : new UsageAdmissionUnavailableError();
    }
  }

  /** Whether [userId] has a live blocking budget — what says whether a failure is open or closed. */
  hasBlocking(userId: string): boolean {
    return this.blocking.has(userId);
  }

  private refusalOf(budget: Budget, spent: bigint, resetsAt: Date): UsageBudgetExceededError {
    const seconds = Math.ceil((resetsAt.getTime() - this.clock.now().getTime()) / 1000);
    return new UsageBudgetExceededError({
      budgetId: budget.id,
      ...budgetTarget(budget),
      limit: budgetAmountText(budget.limit, budget.unit),
      spent: budgetAmountText(spent, budget.unit),
      resetsAt,
      retryAfterSeconds: Math.max(1, seconds),
    });
  }
}
