import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { changeOf } from '../lib/budget-form';
import { draftOf } from '../lib/budget-view';
import { usageKeys } from '../lib/usage-keys';
import { createBudget, deleteBudget, updateBudget } from '../services/budget.service';
import type { BudgetDraft, UsageBudget } from '../types/budget';

/** The budgets, their standings and their alerts are read again — a change moves all three. */
function invalidateBudgets(client: QueryClient): void {
  for (const queryKey of [usageKeys.budgets(), usageKeys.budgetStatus(), usageKeys.alerts()]) {
    void client.invalidateQueries({ queryKey });
  }
}

/** What saving is asked: a new budget, or a change to `budget`. */
interface SaveRequest {
  readonly budget: UsageBudget | null;
  readonly draft: BudgetDraft;
}

/** Creating, editing, deleting and restoring budgets (plan 16, B-28). */
export interface BudgetEdits {
  readonly isSaving: boolean;

  /** Why the last save was refused — inline in the panel, `details[]` beside each field. */
  readonly saveError: AppError | null;

  /** Creates `draft`, or changes `budget` to it; `onSaved` once the server took it. */
  save(budget: UsageBudget | null, draft: BudgetDraft, onSaved: () => void): void;

  /** Deletes a budget, with no question (S-113): `onDeleted` offers the undo. */
  remove(budget: UsageBudget, onDeleted: () => void, onFailed: (error: AppError) => void): void;

  /** The undo of a delete: the same values created again — the same thresholds too (S-113). */
  restore(budget: UsageBudget, onFailed: (error: AppError) => void): void;
}

/**
 * Every change to the user's budgets, each going to the trail before it holds (D-13) — and the
 * reads of the budgets taken down after it, so the list, the bars and the status bar follow.
 */
export function useBudgetEdits(): BudgetEdits {
  const client = useQueryClient();
  const mutation = useMutation<UsageBudget, AppError, SaveRequest>({
    mutationFn: ({ budget, draft }) =>
      budget === null ? createBudget(draft) : updateBudget(budget.id, changeOf(draft, budget)),
    onSuccess: () => {
      invalidateBudgets(client);
    },
  });

  const settle = (
    operation: Promise<unknown>,
    done: () => void,
    onFailed: (error: AppError) => void,
  ): void => {
    operation.then(
      () => {
        invalidateBudgets(client);
        done();
      },
      (error: unknown) => {
        logger.warn({ op: 'usage.budgets', err: error }, 'a budget change was refused');
        onFailed(error as AppError);
      },
    );
  };

  return {
    isSaving: mutation.isPending,
    saveError: mutation.error,
    save: (budget, draft, onSaved) => {
      mutation.mutate({ budget, draft }, { onSuccess: onSaved });
    },
    remove: (budget, onDeleted, onFailed) => {
      settle(deleteBudget(budget.id), onDeleted, onFailed);
    },
    restore: (budget, onFailed) => {
      settle(createBudget(draftOf(budget)), () => undefined, onFailed);
    },
  };
}
