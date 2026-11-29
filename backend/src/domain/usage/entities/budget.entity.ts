import { UsdAmount } from '../value-objects/usd-amount.value-object';
import type { Period } from '../value-objects/usage-period.value-object';
import { periodContaining } from '../value-objects/usage-period.value-object';

export const BUDGET_SCOPES = ['user', 'folder'] as const;
export type BudgetScope = (typeof BUDGET_SCOPES)[number];

export const BUDGET_PERIODS = ['day', 'month'] as const;
export type BudgetPeriod = (typeof BUDGET_PERIODS)[number];

export const BUDGET_UNITS = ['usd', 'tokens'] as const;
export type BudgetUnit = (typeof BUDGET_UNITS)[number];

export const BUDGET_MODES = ['notify', 'block'] as const;
export type BudgetMode = (typeof BUDGET_MODES)[number];

/** The thresholds a budget warns at when nobody chose (plan 16, B-23). */
export const DEFAULT_THRESHOLDS: readonly number[] = [50, 80, 100];

/**
 * A budget of a user, or of a folder of theirs and its subfolders (plan 16, B-23, D-15): a limit per
 * day or per month — in the zone of the user's settings —, in dollars (only the turns of engines that
 * report a cost count) or in tokens, the thresholds it warns at, and whether at 100 % it only warns
 * or also refuses new turns (D-12).
 *
 * The limit is held in **units**: nano-dollars for `usd`, tokens for `tokens` — so every comparison
 * is between two whole numbers, never two floats.
 */
export interface Budget {
  readonly id: string;
  readonly userId: string;
  readonly scope: BudgetScope;
  /** The folder of a folder budget; `null` for one of the user. */
  readonly folder: string | null;
  readonly period: BudgetPeriod;
  readonly unit: BudgetUnit;
  /** In units: nano-dollars or tokens. */
  readonly limit: bigint;
  /** Percentages of the limit, ascending, none repeated. */
  readonly thresholds: readonly number[];
  readonly mode: BudgetMode;
  readonly push: boolean;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly deletedAt: Date | null;
}

/** Units of [unit] as people read them: dollars with two places, or a whole count of tokens. */
export function budgetAmountText(units: bigint, unit: BudgetUnit): string {
  return unit === 'usd'
    ? (UsdAmount.fromNanos(units) ?? UsdAmount.ZERO).toDecimal(2)
    : units.toString();
}

/** What a budget is about — the part a refusal, an alert and the screen all name. */
export function budgetTarget(budget: Budget): Pick<Budget, 'scope' | 'folder' | 'period' | 'unit'> {
  return { scope: budget.scope, folder: budget.folder, period: budget.period, unit: budget.unit };
}

/** What makes two budgets the same one: whose, of what, and per what (D-15, S-95). */
export function sameScope(
  a: Budget,
  b: Pick<Budget, 'userId' | 'scope' | 'folder' | 'period'>,
): boolean {
  return (
    a.userId === b.userId && a.scope === b.scope && a.folder === b.folder && a.period === b.period
  );
}

/** What a budget is, apart from who made it and when — what creating "the same one" compares. */
export function sameValues(
  a: Budget,
  b: Pick<Budget, 'unit' | 'limit' | 'thresholds' | 'mode' | 'push'>,
): boolean {
  return (
    a.unit === b.unit &&
    a.limit === b.limit &&
    a.mode === b.mode &&
    a.push === b.push &&
    a.thresholds.length === b.thresholds.length &&
    a.thresholds.every((threshold, index) => threshold === b.thresholds[index])
  );
}

/**
 * Whether a budget's folder covers [path] — the folder itself and everything under it, by segment:
 * `/a` covers `/a/b`, never `/ab` (S-90). A budget of the user covers every path.
 */
export function covers(budget: Pick<Budget, 'scope' | 'folder'>, path: string): boolean {
  if (budget.scope === 'user' || budget.folder === null) {
    return true;
  }

  const folder = budget.folder.endsWith('/') ? budget.folder.slice(0, -1) : budget.folder;
  return path === folder || path.startsWith(`${folder}/`);
}

/** The period of [budget] that [instant] is in, cut in [timeZone] — midnight local, or the 1st (S-91). */
export function budgetPeriodAt(
  budget: Pick<Budget, 'period'>,
  instant: Date,
  timeZone: string,
): Period {
  return periodContaining(instant, timeZone, budget.period);
}

/** Whether [spent] reached [percent] % of [limit] — in whole numbers, so 100 % is exactly the limit (S-88). */
function reached(spent: bigint, limit: bigint, percent: number): boolean {
  return spent * 100n >= limit * BigInt(percent);
}

/**
 * The thresholds of [budget] a spend crossed going from [before] to [after], in ascending order —
 * several at once when one turn jumps past more than one (40 % → 110 % crosses 50, 80 and 100,
 * S-89), and a spend exactly at a threshold crosses it (S-88).
 */
export function crossedThresholds(
  budget: Pick<Budget, 'limit' | 'thresholds'>,
  before: bigint,
  after: bigint,
): number[] {
  return budget.thresholds.filter(
    (threshold) =>
      !reached(before, budget.limit, threshold) && reached(after, budget.limit, threshold),
  );
}

/** The share of the limit spent, as a whole percent rounded down — past 100 when overspent. */
export function percentSpent(budget: Pick<Budget, 'limit'>, spent: bigint): number {
  return budget.limit === 0n ? 0 : Number((spent * 100n) / budget.limit);
}

/** Where a budget stands: inside, near (from its highest threshold below 100), or exceeded (100 %+). */
export type BudgetState = 'within' | 'near' | 'exceeded';

export function stateOf(budget: Pick<Budget, 'limit' | 'thresholds'>, spent: bigint): BudgetState {
  if (reached(spent, budget.limit, 100)) {
    return 'exceeded';
  }
  const near = budget.thresholds.filter((threshold) => threshold < 100).at(-1);
  return near !== undefined && reached(spent, budget.limit, near) ? 'near' : 'within';
}

/** A budget as the admission weighs it: how much of its current period is spent, and when it turns. */
export interface WeighedBudget {
  readonly budget: Budget;
  readonly spent: bigint;
  readonly resetsAt: Date;
}

/**
 * The budget that refuses a new turn, if any (plan 16, D-12, S-92, S-107): only a **blocking** one,
 * and only from 100 %. A budget that only warns never refuses. With several exceeded, the tightest
 * decides — the one that turns last, since the prompt waits for every one of them; at the same turn,
 * the most overspent — and it is the one the refusal names.
 */
export function refusingBudget(weighed: readonly WeighedBudget[]): WeighedBudget | null {
  const exceeded = weighed.filter(
    (entry) => entry.budget.mode === 'block' && reached(entry.spent, entry.budget.limit, 100),
  );

  return exceeded.reduce<WeighedBudget | null>((tightest, entry) => {
    if (tightest === null) {
      return entry;
    }
    const later = entry.resetsAt.getTime() - tightest.resetsAt.getTime();
    if (later !== 0) {
      return later > 0 ? entry : tightest;
    }
    return percentSpent(entry.budget, entry.spent) > percentSpent(tightest.budget, tightest.spent)
      ? entry
      : tightest;
  }, null);
}
