import { useMemo } from 'react';

import type { AppError } from '@/shared/api/errors';
import { useEngines } from '@/features/session';
import { useFolderChoices } from '@/features/workspace';
import { budgetUnit, rowsOf } from '../lib/budget-view';
import { usageKeys } from '../lib/usage-keys';
import { browserZone, todayIn } from '../lib/usage-period';
import { fetchBudgets, fetchBudgetStatus } from '../services/budget.service';
import { fetchUsageSettings } from '../services/usage.service';
import type { BudgetRow, BudgetStatus, BudgetUnit, UsageBudget } from '../types/budget';
import type { UsageSettings } from '../types/usage';
import { useUsageRead } from './usage-read';
import { useUsageFacets } from './useUsageReads';

/** The budgets of the user with where each stands, and what was spent today. */
export interface BudgetRows {
  readonly rows: readonly BudgetRow[];

  /** Dollars spent today, as the contract writes them — `null` before the standings are read. */
  readonly todayCostUsd: string | null;

  /** Reading the budgets, with none to show yet. */
  readonly isLoading: boolean;
  readonly error: AppError | null;
  retry(): void;
}

/**
 * The live budgets and their standings (plan 16, B-27, B-28), held in the cache with the other reads
 * of the usage screen — so every `turn.completed` takes them down too (S-67). A standing that fails
 * leaves the budgets on screen, without their bars.
 */
export function useBudgetRows(): BudgetRows {
  const budgets = useUsageRead<readonly UsageBudget[]>(usageKeys.budgets(), fetchBudgets);
  const status = useUsageRead<BudgetStatus>(usageKeys.budgetStatus(), fetchBudgetStatus);
  const rows = useMemo(() => rowsOf(budgets.data ?? [], status.data), [budgets.data, status.data]);

  return {
    rows,
    todayCostUsd: status.data?.todayCostUsd ?? null,
    isLoading: budgets.isLoading,
    error: budgets.error,
    retry: () => {
      budgets.retry();
      status.retry();
    },
  };
}

/** The unit a new budget is in, from what the engines that are on report (B-23). */
export function useBudgetUnit(): BudgetUnit {
  const { directory } = useEngines();
  return budgetUnit(directory?.engines ?? []);
}

/**
 * The zone the periods turn in — the user's, read from the settings the screen already holds, or
 * the browser's until they are. Never records anything: the screen's `useUsageSettings` does.
 */
export function useBudgetZone(): string {
  const settings = useUsageRead<UsageSettings>(usageKeys.settings(), fetchUsageSettings);
  return settings.data?.timeZone ?? browserZone();
}

/**
 * The folders a folder budget can be of — never typed (D-15): the open tabs and the recent folders of
 * the workbench, and the folders that spent this month.
 */
export function useBudgetFolders(current: string | undefined, timeZone: string): readonly string[] {
  const choices = useFolderChoices(current);
  const today = todayIn(timeZone);
  const query = useMemo(
    () => ({ from: `${today.slice(0, 8)}01`, to: today, timeZone, models: [], folder: undefined }),
    [today, timeZone],
  );
  const facets = useUsageFacets(query);

  return useMemo(() => [...new Set([...choices, ...facets.folders])], [choices, facets.folders]);
}
