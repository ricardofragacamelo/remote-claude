import { DomainError } from '@domain/shared';

/** A budget id that names no budget at all (plan 16, B-24, S-96) — `404`. */
export class UsageBudgetNotFoundError extends DomainError {
  readonly code = 'USAGE_BUDGET_NOT_FOUND';
  readonly messageKey = 'usage.error.budgetNotFound';

  constructor(readonly budgetId: string) {
    super(`no budget ${budgetId}`, { budgetId });
  }
}
