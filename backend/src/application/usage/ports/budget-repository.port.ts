import type { Budget, Period } from '@domain/usage';

/** One threshold of one budget crossed in one period, as it is kept (plan 16, B-25). */
export interface BudgetAlert {
  readonly id: string;
  readonly budgetId: string;
  readonly userId: string;
  readonly periodStart: Date;
  readonly threshold: number;
  /** In the budget's units, when it was crossed. */
  readonly spent: bigint;
  readonly limit: bigint;
  readonly createdAt: Date;
  readonly seenAt: Date | null;
}

/** Where the budgets and their alerts are kept — every read is the owner's. */
export interface BudgetRepository {
  /** The live budgets of [userId], oldest first. */
  live(userId: string): Promise<readonly Budget[]>;
  /** A budget by id, deleted or not, whoever's — `null` when there is none. */
  find(budgetId: string): Promise<Budget | null>;
  /** The live budget of the same user, scope, folder and period, if any. */
  liveOfScope(
    budget: Pick<Budget, 'userId' | 'scope' | 'folder' | 'period'>,
  ): Promise<Budget | null>;
  insert(budget: Budget): Promise<Budget>;
  update(budget: Budget): Promise<Budget>;
  /** Every user with at least one live blocking budget — what the admission keeps in memory. */
  blockingOwners(): Promise<readonly string[]>;
  /**
   * What [budget] counts as spent in [period]: nano-dollars of the turns of known cost, or every
   * token of the turns — of its folder and subfolders for a folder budget.
   */
  spentOf(budget: Budget, period: Period): Promise<bigint>;
  /** Keeps the alerts not kept yet — the unique key leaves the second of two at once out (S-99). */
  insertAlerts(alerts: readonly BudgetAlert[]): Promise<readonly BudgetAlert[]>;
  /** [userId]'s alerts created since [since], newest first, at most [limit]. */
  alertsOf(userId: string, since: Date | null, limit: number): Promise<readonly BudgetAlert[]>;
  /** Marks an alert of [userId] seen at [at], once; `null` when it is not one of theirs. */
  markSeen(userId: string, alertId: string, at: Date): Promise<BudgetAlert | null>;
}

/** Resolves the folder of a folder budget: inside the allowlist, existing, canonical (S-94). */
export interface BudgetFolderResolver {
  /**
   * @throws {import('@domain/workspace').WorkspaceNotAllowedError} outside every root
   * @throws {import('@domain/workspace').WorkspaceNotFoundError} a folder that does not exist
   */
  resolve(userId: string, folder: string): Promise<string>;
}

/** Tells the owner's approved phones that a threshold was crossed (D-14) — never rejects. */
export interface BudgetAlertNotifier {
  notify(alert: BudgetAlert, budget: Budget): Promise<void>;
}

export const BUDGET_REPOSITORY = Symbol('BudgetRepository');
export const BUDGET_FOLDER_RESOLVER = Symbol('BudgetFolderResolver');
export const BUDGET_ALERT_NOTIFIER = Symbol('BudgetAlertNotifier');
