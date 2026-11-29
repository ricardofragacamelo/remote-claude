import { PiggyBank } from 'lucide-react';

import { BudgetsTab } from './components/BudgetsTab';
import { BUDGETS_TAB } from './lib/budget-help';
import { usageTabs } from './lib/usage-tabs';

/**
 * Puts the budgets of F3 in the usage screen, at load (plan 16, B-28): a tab of its own, through the
 * same registry the search and the tab list read — so `?tab=budgets` is a tab the moment the feature
 * is imported.
 *
 * @returns the way to take it back out
 */
export function registerBudgets(): () => void {
  return usageTabs.register({
    id: BUDGETS_TAB,
    position: 600,
    labelKey: 'usage.tab.budgets',
    icon: PiggyBank,
    Body: BudgetsTab,
  });
}

registerBudgets();
