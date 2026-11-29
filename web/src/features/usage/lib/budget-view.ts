import type { TFunction } from 'i18next';
import { CircleCheck, OctagonX, TriangleAlert } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import { formatCount, formatUsd } from './usage-format';
import type {
  BudgetDraft,
  BudgetRow,
  BudgetScope,
  BudgetStanding,
  BudgetState,
  BudgetStatus,
  BudgetUnit,
  UsageBudget,
} from '../types/budget';

/** What a budget is called — by its scope and its period, keys named in full for the i18n check. */
const NAMES = {
  user: { day: 'usage.budget.nameUserDay', month: 'usage.budget.nameUserMonth' },
  folder: { day: 'usage.budget.nameFolderDay', month: 'usage.budget.nameFolderMonth' },
} as const;

/** What a budget is called on screen: "Daily budget", "Monthly budget for /srv/app". */
export function budgetName(
  budget: Pick<UsageBudget, 'scope' | 'folder' | 'period'>,
  t: TFunction,
): string {
  return t(NAMES[budget.scope][budget.period], { folder: budget.folder ?? '' });
}

/** An amount in a budget's unit: dollars in the active language, or a count of tokens. */
export function amountText(value: string, unit: BudgetUnit, locale: string, t: TFunction): string {
  const number = Number(value);
  const safe = Number.isFinite(number) ? number : 0;

  return unit === 'usd'
    ? formatUsd(safe, locale)
    : t('usage.budget.tokens', { amount: formatCount(safe, locale) });
}

/** How each state looks — never by colour alone: an icon and a word go with it (S-112). */
export const STATE_LOOK: Readonly<
  Record<
    BudgetState,
    { readonly icon: LucideIcon; readonly tone: string; readonly labelKey: string }
  >
> = {
  within: { icon: CircleCheck, tone: 'text-success', labelKey: 'usage.budget.stateWithin' },
  near: { icon: TriangleAlert, tone: 'text-warning', labelKey: 'usage.budget.stateNear' },
  exceeded: { icon: OctagonX, tone: 'text-destructive', labelKey: 'usage.budget.stateExceeded' },
};

/** Where the bar of each state is filled — the same tokens as its text. */
export const STATE_FILL: Readonly<Record<BudgetState, string>> = {
  within: 'bg-success',
  near: 'bg-warning',
  exceeded: 'bg-destructive',
};

/** Each budget with where it stands — the standings matched by id, `null` for one they lack. */
export function rowsOf(
  budgets: readonly UsageBudget[],
  status: BudgetStatus | undefined,
): readonly BudgetRow[] {
  const standings = status?.budgets ?? [];

  return budgets.map((budget) => ({
    budget,
    standing: standings.find((each) => each.budgetId === budget.id) ?? null,
  }));
}

/** The budget closest to its limit — the one the status bar speaks of (S-110) — or `null`. */
export function tightest(
  rows: readonly BudgetRow[],
): { readonly budget: UsageBudget; readonly standing: BudgetStanding } | null {
  let found: { readonly budget: UsageBudget; readonly standing: BudgetStanding } | null = null;

  for (const { budget, standing } of rows) {
    if (standing !== null && standing.percent > (found?.standing.percent ?? -1)) {
      found = { budget, standing };
    }
  }

  return found;
}

/** What the list of budgets is narrowed by (B-28). */
export interface BudgetFilters {
  readonly scope: BudgetScope | 'all';
  readonly state: BudgetState | 'all';
}

export const NO_BUDGET_FILTERS: BudgetFilters = { scope: 'all', state: 'all' };

/** The rows the filters keep — a row whose standing is unknown is kept only with every state. */
export function filterRows(
  rows: readonly BudgetRow[],
  filters: BudgetFilters,
): readonly BudgetRow[] {
  return rows.filter(
    (row) =>
      (filters.scope === 'all' || row.budget.scope === filters.scope) &&
      (filters.state === 'all' || row.standing?.state === filters.state),
  );
}

/** The engines as the unit of a budget sees them: whether each is on, and what cost it reports. */
export interface CostEngine {
  readonly state: string;
  readonly capabilities: { readonly cost: string };
}

/**
 * The unit a new budget is in (B-23): dollars when an engine that is on reports a cost — and then
 * only dollars —, tokens when none does. Before the engines are read, dollars.
 */
export function budgetUnit(engines: readonly CostEngine[]): BudgetUnit {
  const on = engines.filter((engine) => engine.state === 'available');
  const counted = on.length === 0 ? engines : on;

  return counted.length === 0 || counted.some((engine) => engine.capabilities.cost === 'usd')
    ? 'usd'
    : 'tokens';
}

/** The values a budget was created with — what the undo of its delete sends again (S-113). */
export function draftOf(budget: UsageBudget): BudgetDraft {
  return {
    scope: budget.scope,
    folder: budget.folder,
    period: budget.period,
    unit: budget.unit,
    limit: budget.limit,
    thresholds: budget.thresholds,
    mode: budget.mode,
    push: budget.push,
  };
}
