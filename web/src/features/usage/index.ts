/**
 * Public surface of the `usage` feature — "Usage and cost" (plan 16, F2, F3): how much the agents
 * cost, where and with what, and the budgets that warn — or refuse new prompts — at their limit. The
 * engines hang what only they have on `usagePanels`; the budgets come in as a tab of `usageTabs`.
 *
 * Importing it puts the budgets tab in the screen (`./register`), at load.
 */
import './register';

export { UsageScreen } from './components/UsageScreen';
export type { UsageScreenProps } from './components/UsageScreen';
export { BudgetRefusal } from './components/BudgetRefusal';
export { BudgetStatusItem } from './components/BudgetStatusItem';
export { USAGE_SHORTCUT_COMMANDS } from './hooks/useUsageCommands';
export { useBudgetAlerts } from './hooks/useBudgetAlerts';
export { useUsageRefresh } from './hooks/useUsageRefresh';
export { BUDGETS_TAB } from './lib/budget-help';
export { amountText, budgetName } from './lib/budget-view';
export { USAGE_BUDGET_EXCEEDED } from './lib/budget-refusal';
export { DEFAULT_USAGE_SEARCH, readUsageSearch } from './lib/usage-search';
export type { UsageSearch } from './lib/usage-search';
export { usagePanelAnchor, usagePanels } from './lib/usage-panels';
export type { UsagePanel, UsagePanelProps } from './lib/usage-panels';
export { usageTabs } from './lib/usage-tabs';
export type { UsageTab, UsageTabBodyProps } from './lib/usage-tabs';
export type { UsageNavigation, UsageView } from './lib/usage-view';
export type { UsageSubject } from './types/usage';
