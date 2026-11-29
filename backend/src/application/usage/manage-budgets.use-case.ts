import type { RecordAuditEventUseCase } from '@application/audit';
import { UserId } from '@domain/auth';
import type { AuditEventKind } from '@domain/audit';
import type { Clock, IdGenerator } from '@domain/shared';
import {
  crossedThresholds,
  sameValues,
  UsageBudgetConflictError,
  UsageBudgetNotFoundError,
  UsageForbiddenError,
} from '@domain/usage';
import type { Budget, BudgetMode, BudgetPeriod, BudgetScope, BudgetUnit } from '@domain/usage';
import type { BudgetPeriods } from './budget-periods';
import type { BudgetAlertsRaiser } from './evaluate-budgets.use-case';
import type { BudgetFolderResolver, BudgetRepository } from './ports/budget-repository.port';

/** What a budget is made of, as the person chose it — validated by the boundary already. */
export interface BudgetDraft {
  readonly scope: BudgetScope;
  readonly folder: string | null;
  readonly period: BudgetPeriod;
  readonly unit: BudgetUnit;
  /** In units: nano-dollars or tokens. */
  readonly limit: bigint;
  readonly thresholds: readonly number[];
  readonly mode: BudgetMode;
  readonly push: boolean;
}

/** What may change in a budget: everything but its scope, folder and period — those make another one. */
export type BudgetChange = {
  readonly [K in 'unit' | 'limit' | 'thresholds' | 'mode' | 'push']?: BudgetDraft[K] | undefined;
};

/** [change] without the fields it leaves as they are — an absent field never erases a value. */
function definedOf(change: BudgetChange): Partial<BudgetDraft> {
  return Object.fromEntries(
    Object.entries(change).filter(([, value]) => value !== undefined),
  ) as Partial<BudgetDraft>;
}

/** Whoever holds the live blocking budgets in memory, told of every change (S-104). */
export interface BlockingBudgetsIndex {
  changed(userId: string, live: readonly Budget[]): void;
}

/** The facts of a budget the trail keeps — never anything a conversation said (D-13). */
function detailsOf(budget: Budget, before: Budget | null): Record<string, unknown> {
  return {
    scope: budget.scope,
    folder: budget.folder,
    period: budget.period,
    unit: budget.unit,
    limitBefore: before?.limit.toString() ?? null,
    limit: budget.limit.toString(),
    mode: budget.mode,
    push: budget.push,
  };
}

/**
 * Creates, edits and deletes the caller's budgets (plan 16, B-24, D-13).
 *
 * Every change goes to the trail **before** it holds — a trail that cannot take it is a change that
 * does not happen (S-98). Creating the same budget again answers the existing one; another one of the
 * same scope and period is a conflict (S-95). Deleting is a soft delete, and deleting twice answers the
 * same deleted budget (S-97) — which is what lets the screen undo it. Lowering the limit below what is
 * already spent raises the alerts at once (S-100).
 */
export class ManageBudgetsUseCase {
  constructor(
    private readonly budgets: BudgetRepository,
    private readonly folders: BudgetFolderResolver,
    private readonly trail: RecordAuditEventUseCase,
    private readonly alerts: BudgetAlertsRaiser,
    private readonly periods: BudgetPeriods,
    private readonly index: BlockingBudgetsIndex,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  list(userId: string): Promise<readonly Budget[]> {
    return this.budgets.live(userId);
  }

  /**
   * @throws {UsageBudgetConflictError} another live budget of the same scope and period (S-95)
   * @throws the folder resolver's `WORKSPACE_NOT_ALLOWED` / `WORKSPACE_NOT_FOUND` (S-94)
   */
  async create(userId: string, draft: BudgetDraft): Promise<Budget> {
    const folder =
      draft.scope === 'folder' && draft.folder !== null
        ? await this.folders.resolve(userId, draft.folder)
        : null;
    const scope = { userId, scope: draft.scope, folder, period: draft.period };
    const existing = await this.budgets.liveOfScope(scope);

    if (existing !== null) {
      if (sameValues(existing, draft)) {
        return existing;
      }
      throw new UsageBudgetConflictError(existing.id);
    }

    const now = this.clock.now();
    const budget: Budget = {
      ...draft,
      ...scope,
      id: this.ids.next(),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await this.record(budget, 'usage.budgetCreated', null);
    const created = await this.budgets.insert(budget);
    await this.settled(userId, created);
    return created;
  }

  /**
   * @throws {UsageBudgetNotFoundError} no such budget, or a deleted one
   * @throws {UsageForbiddenError} somebody else's (S-96)
   */
  async update(userId: string, budgetId: string, change: BudgetChange): Promise<Budget> {
    const before = await this.owned(userId, budgetId);
    if (before.deletedAt !== null) {
      throw new UsageBudgetNotFoundError(budgetId);
    }

    const budget: Budget = { ...before, ...definedOf(change), updatedAt: this.clock.now() };
    await this.record(budget, 'usage.budgetUpdated', before);
    const updated = await this.budgets.update(budget);
    await this.settled(userId, updated);
    return updated;
  }

  /**
   * @throws {UsageBudgetNotFoundError} no such budget
   * @throws {UsageForbiddenError} somebody else's (S-96)
   */
  async delete(userId: string, budgetId: string): Promise<Budget> {
    const before = await this.owned(userId, budgetId);
    if (before.deletedAt !== null) {
      return before;
    }

    const now = this.clock.now();
    const budget: Budget = { ...before, deletedAt: now, updatedAt: now };
    await this.record(budget, 'usage.budgetDeleted', before);
    const deleted = await this.budgets.update(budget);
    this.index.changed(userId, await this.budgets.live(userId));
    return deleted;
  }

  private async owned(userId: string, budgetId: string): Promise<Budget> {
    const budget = await this.budgets.find(budgetId);
    if (budget === null) {
      throw new UsageBudgetNotFoundError(budgetId);
    }
    if (budget.userId !== userId) {
      throw new UsageForbiddenError(budgetId);
    }
    return budget;
  }

  private async record(budget: Budget, kind: AuditEventKind, before: Budget | null): Promise<void> {
    await this.trail.execute({
      userId: UserId.create(budget.userId),
      kind,
      subjectId: budget.id,
      subjectLabel: budget.folder ?? budget.period,
      details: detailsOf(budget, before),
      at: this.clock.now(),
    });
  }

  /** The index learns of the change, and a limit now below the spend raises its alerts (S-100). */
  private async settled(userId: string, budget: Budget): Promise<void> {
    this.index.changed(userId, await this.budgets.live(userId));
    const timeZone = await this.periods.zoneOf(userId);
    const [weighed] = await this.periods.weigh([budget], timeZone);
    if (weighed !== undefined && crossedThresholds(budget, 0n, weighed.spent).length > 0) {
      await this.alerts.raise(budget, this.periods.periodOf(budget, timeZone), 0n, weighed.spent);
    }
  }
}
