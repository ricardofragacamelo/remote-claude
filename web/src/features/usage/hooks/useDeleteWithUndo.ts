import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';

import type { AppError } from '@/shared/api/errors';
import { budgetName } from '../lib/budget-view';
import type { UsageBudget } from '../types/budget';
import { useBudgetEdits } from './useBudgetEdits';

/**
 * Deleting a budget with no question (plan 16, B-28, S-113): it leaves the list, and a toast offers
 * the undo, which creates the same values again — the same thresholds too. A confirmation is kept for
 * what cannot be undone. A delete or an undo that fails says why in a toast of its own.
 */
export function useDeleteWithUndo(): (budget: UsageBudget) => void {
  const { t } = useTranslation();
  const edits = useBudgetEdits();
  const failed = (error: AppError): void => {
    toast.error(t(error.messageKey, error.params));
  };

  return (budget) => {
    edits.remove(
      budget,
      () => {
        toast(t('usage.budget.deleted', { name: budgetName(budget, t) }), {
          action: {
            label: t('usage.budget.undo'),
            onClick: () => {
              edits.restore(budget, failed);
            },
          },
        });
      },
      failed,
    );
  };
}
