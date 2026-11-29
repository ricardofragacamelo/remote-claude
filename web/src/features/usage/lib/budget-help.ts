import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/** The id of the budgets tab of the usage screen (plan 16, B-28). */
export const BUDGETS_TAB = 'budgets';

/** The anchors of the parts of the budgets help — what a "learn more" of the tab opens. */
export const BUDGET_HELP = {
  what: 'usage-budget-what',
  modes: 'usage-budget-modes',
  soft: 'usage-budget-soft',
  ceiling: 'usage-budget-ceiling',
  period: 'usage-budget-period',
  folder: 'usage-budget-folder',
  units: 'usage-budget-units',
  push: 'usage-budget-push',
} as const;

/** Each part: its anchor, its heading's key and its body's key — literals, for the orphan check. */
const PARTS: readonly (readonly [string, string, string])[] = [
  [BUDGET_HELP.what, 'usage.help.budgetWhatHeading', 'usage.help.budgetWhatBody'],
  [BUDGET_HELP.modes, 'usage.help.budgetModesHeading', 'usage.help.budgetModesBody'],
  [BUDGET_HELP.soft, 'usage.help.budgetSoftHeading', 'usage.help.budgetSoftBody'],
  [BUDGET_HELP.ceiling, 'usage.help.budgetCeilingHeading', 'usage.help.budgetCeilingBody'],
  [BUDGET_HELP.period, 'usage.help.budgetPeriodHeading', 'usage.help.budgetPeriodBody'],
  [BUDGET_HELP.folder, 'usage.help.budgetFolderHeading', 'usage.help.budgetFolderBody'],
  [BUDGET_HELP.units, 'usage.help.budgetUnitsHeading', 'usage.help.budgetUnitsBody'],
  [BUDGET_HELP.push, 'usage.help.budgetPushHeading', 'usage.help.budgetPushBody'],
];

/**
 * The budgets' own part of the usage help (plan 16, B-29, S-115): what a budget is; warning versus
 * refusing; that the limit is soft — the turn that crosses it finishes, prompts already accepted run,
 * sessions in parallel may cross it together —; the hard ceiling per session and how it differs;
 * when the period turns; that a folder budget covers its subfolders; which agents a budget counts;
 * and the push, with why it may not arrive.
 */
export function budgetHelp(t: TFunction): HelpExtra[] {
  return PARTS.map(([id, heading, body]) => ({ id, heading: t(heading), body: t(body) }));
}
