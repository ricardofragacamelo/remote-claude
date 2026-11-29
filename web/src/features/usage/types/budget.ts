import type {
  UsageBudget as ContractUsageBudget,
  UsageBudgetAlert,
  UsageBudgetStatusPayload,
  UsageBudgetStatusPayloadBudgetsItem,
} from '@remote-claude/contracts';

/** A budget of the user (plan 16, B-23): of the user or of a folder, by day or by month. */
export type UsageBudget = ContractUsageBudget;

export type BudgetScope = UsageBudget['scope'];
export type BudgetPeriod = UsageBudget['period'];
export type BudgetUnit = UsageBudget['unit'];
export type BudgetMode = UsageBudget['mode'];

/** Where one budget stands in its current period. */
export type BudgetStanding = UsageBudgetStatusPayloadBudgetsItem;

/** `within`, `near` — from the highest threshold below 100 — or `exceeded`, from 100 %. */
export type BudgetState = BudgetStanding['state'];

/** `GET /usage/budgets/status`: every standing, and what was spent today. */
export type BudgetStatus = UsageBudgetStatusPayload;

/** One threshold of one budget crossed in one period (B-25). */
export type BudgetAlert = UsageBudgetAlert;

/** What creating a budget sends — and what the undo of a delete sends again, identical (S-113). */
export interface BudgetDraft {
  readonly scope: BudgetScope;

  /** The folder of a folder budget; `null` for one of the user. */
  readonly folder: string | null;
  readonly period: BudgetPeriod;
  readonly unit: BudgetUnit;

  /** Dollars with up to two places, or a whole count of tokens. */
  readonly limit: string;
  readonly thresholds: readonly number[];
  readonly mode: BudgetMode;
  readonly push: boolean;
}

/** What editing a budget may change — its scope, folder and period are what it is. */
export type BudgetChange = Partial<
  Pick<BudgetDraft, 'limit' | 'thresholds' | 'mode' | 'push' | 'unit'>
>;

/** A budget with where it stands — `null` before the standings are read, or for one they lack. */
export interface BudgetRow {
  readonly budget: UsageBudget;
  readonly standing: BudgetStanding | null;
}
