import {
  isUsageBudgetAlertListPayload,
  isUsageBudgetAlertViewPayload,
  isUsageBudgetListPayload,
  isUsageBudgetStatusPayload,
  isUsageBudgetViewPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { checked } from '@/shared/api/checked';
import type {
  BudgetAlert,
  BudgetChange,
  BudgetDraft,
  BudgetStatus,
  UsageBudget,
} from '../types/budget';

/** The path of one budget — its id escaped, whatever it holds. */
function budgetPath(budgetId: string): string {
  return `/usage/budgets/${encodeURIComponent(budgetId)}`;
}

/** The caller's live budgets (plan 16, B-24). */
export async function fetchBudgets(): Promise<readonly UsageBudget[]> {
  const payload = await api.get<unknown>('/usage/budgets');
  return checked(payload, isUsageBudgetListPayload, 'usage-budgets-shape').budgets;
}

/** Where each live budget stands in its period, and what was spent today (B-25, B-27). */
export async function fetchBudgetStatus(): Promise<BudgetStatus> {
  const payload = await api.get<unknown>('/usage/budgets/status');
  return checked(payload, isUsageBudgetStatusPayload, 'usage-budget-status-shape');
}

/**
 * Creates a budget — the same values again answer the one that exists, which is what the undo of a
 * delete relies on (S-95, S-113).
 *
 * @throws {import('@/shared/api/errors').AppError} `INVALID_INPUT` with `details[]` (S-93);
 *   `USAGE_BUDGET_CONFLICT` for the same scope and period with other values (S-95);
 *   `WORKSPACE_NOT_ALLOWED` / `WORKSPACE_NOT_FOUND` for the folder (S-94)
 */
export async function createBudget(draft: BudgetDraft): Promise<UsageBudget> {
  const payload = await api.post<unknown>('/usage/budgets', draft);
  return checked(payload, isUsageBudgetViewPayload, 'usage-budget-shape');
}

/**
 * Changes the limit, the thresholds, the mode or the push of a budget.
 *
 * @throws {import('@/shared/api/errors').AppError} `USAGE_BUDGET_NOT_FOUND`; `FORBIDDEN` for
 *   somebody else's (S-96)
 */
export async function updateBudget(budgetId: string, change: BudgetChange): Promise<UsageBudget> {
  const payload = await api.patch<unknown>(budgetPath(budgetId), change);
  return checked(payload, isUsageBudgetViewPayload, 'usage-budget-shape');
}

/** Deletes a budget — the second time answers the same deleted one (S-97). */
export async function deleteBudget(budgetId: string): Promise<UsageBudget> {
  const payload = await api.delete<unknown>(budgetPath(budgetId));
  return checked(payload, isUsageBudgetViewPayload, 'usage-budget-shape');
}

/** The caller's alerts since `since`, newest first — seen or not, seen being the owner's (S-109). */
export async function fetchBudgetAlerts(since: string): Promise<readonly BudgetAlert[]> {
  const query = new URLSearchParams({ since });
  const payload = await api.get<unknown>(`/usage/alerts?${query.toString()}`);
  return checked(payload, isUsageBudgetAlertListPayload, 'usage-alerts-shape').alerts;
}

/** Marks an alert seen, on every device of its owner — the second time changes nothing. */
export async function markAlertSeen(alertId: string): Promise<BudgetAlert> {
  const payload = await api.post<unknown>(`/usage/alerts/${encodeURIComponent(alertId)}/seen`, {});
  return checked(payload, isUsageBudgetAlertViewPayload, 'usage-alert-shape');
}
