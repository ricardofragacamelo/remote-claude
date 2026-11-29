import { DomainError } from '@domain/shared';

/** What a refusal by a budget says, all of it — the screen builds the whole sentence from it. */
export interface BudgetExceededFacts {
  readonly budgetId: string;
  readonly scope: 'user' | 'folder';
  /** The folder of a folder budget, `null` for one of the user's. */
  readonly folder: string | null;
  readonly period: 'day' | 'month';
  readonly unit: 'usd' | 'tokens';
  /** The limit, as a decimal string in dollars or a whole count of tokens. */
  readonly limit: string;
  /** What was spent in the period, in the same unit. */
  readonly spent: string;
  /** When the period turns, and the budget lets prompts through again. */
  readonly resetsAt: Date;
  /** Seconds until {@link resetsAt}, at least one. */
  readonly retryAfterSeconds: number;
}

/**
 * A blocking budget reached 100 %, and a new turn is refused (plan 16, D-12, S-101) — `429`.
 *
 * It is "a limit of ours", as the catalogue defines `429`: the turn that crossed it already ended,
 * prompts already accepted still run, and this refuses only what arrives after. `retryAfterSeconds`
 * rides in the params because a WebSocket frame has no header to carry a `Retry-After` in.
 */
export class UsageBudgetExceededError extends DomainError {
  readonly code = 'USAGE_BUDGET_EXCEEDED';
  readonly messageKey = 'usage.error.budgetExceeded';

  constructor(readonly facts: BudgetExceededFacts) {
    super(`the ${facts.period} budget ${facts.budgetId} is exhausted`, {
      budgetId: facts.budgetId,
      scope: facts.scope,
      ...(facts.folder === null ? {} : { folder: facts.folder }),
      period: facts.period,
      unit: facts.unit,
      limit: facts.limit,
      spent: facts.spent,
      resetsAt: facts.resetsAt.toISOString(),
      retryAfterSeconds: facts.retryAfterSeconds,
    });
  }
}
