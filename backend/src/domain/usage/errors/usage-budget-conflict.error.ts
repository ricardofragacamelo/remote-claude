import { DomainError } from '@domain/shared';

/**
 * A budget for the same scope and period already exists, with other values (plan 16, B-24, S-95)
 * — `409`. The same values are not a conflict: creating them again answers the existing one.
 */
export class UsageBudgetConflictError extends DomainError {
  readonly code = 'USAGE_BUDGET_CONFLICT';
  readonly messageKey = 'usage.error.budgetConflict';

  constructor(readonly existingId: string) {
    super(`a budget for the same scope and period already exists: ${existingId}`, {
      budgetId: existingId,
    });
  }
}
