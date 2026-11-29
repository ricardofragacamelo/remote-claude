/**
 * Public surface of the `usage` domain (plan 16): what each turn used and cost, the periods it is
 * summed over, and the user's budgets. Neutral — no engine's name, no field of any engine’s own library: the running
 * totals an engine reports are its own extension's to difference (`domain/engines/<engine>/usage/`),
 * and only the canonical delta reaches here.
 */
export { UsdAmount } from './value-objects/usd-amount.value-object';
export {
  addCounts,
  cacheHitRatio,
  isCount,
  TOKEN_CATEGORIES,
  totalTokens,
} from './value-objects/token-counts.value-object';
export type { TokenCategory, TokenCounts } from './value-objects/token-counts.value-object';
export { COST_BASES, PRICE_BASES, TURN_OUTCOMES } from './value-objects/cost-basis.value-object';
export type { CostBasis, PriceBasis, TurnOutcome } from './value-objects/cost-basis.value-object';
export {
  addDays,
  compareDates,
  daysBetween,
  formatLocalDate,
  isTimeZone,
  localDateOf,
  nextPeriodStartDate,
  parseLocalDate,
  periodContaining,
  periodStartDate,
  previousPeriod,
  startOfDay,
} from './value-objects/usage-period.value-object';
export type { Granularity, LocalDate, Period } from './value-objects/usage-period.value-object';
export type { UsageTurn, UsageTurnModel } from './entities/usage-turn.entity';
export {
  BUDGET_MODES,
  BUDGET_PERIODS,
  BUDGET_SCOPES,
  BUDGET_UNITS,
  budgetAmountText,
  budgetPeriodAt,
  budgetTarget,
  covers,
  crossedThresholds,
  DEFAULT_THRESHOLDS,
  percentSpent,
  refusingBudget,
  sameScope,
  sameValues,
  stateOf,
} from './entities/budget.entity';
export type {
  Budget,
  BudgetMode,
  BudgetPeriod,
  BudgetScope,
  BudgetState,
  BudgetUnit,
  WeighedBudget,
} from './entities/budget.entity';
export {
  ADMISSION_UNAVAILABLE_RETRY_SECONDS,
  UsageAdmissionUnavailableError,
} from './errors/usage-admission-unavailable.error';
export { UsageRangeTooLongError } from './errors/usage-range-too-long.error';
export { UsageExportTooLargeError } from './errors/usage-export-too-large.error';
export { UsageBudgetNotFoundError } from './errors/usage-budget-not-found.error';
export { UsageBudgetConflictError } from './errors/usage-budget-conflict.error';
export { UsageBudgetExceededError } from './errors/usage-budget-exceeded.error';
export { UsageNotFoundError } from './errors/usage-not-found.error';
export { UsageForbiddenError } from './errors/usage-forbidden.error';
export { UsageCursorInvalidError } from './errors/usage-cursor-invalid.error';
export { UsageTimeZoneUnknownError } from './errors/usage-time-zone-unknown.error';
export type { BudgetExceededFacts } from './errors/usage-budget-exceeded.error';
