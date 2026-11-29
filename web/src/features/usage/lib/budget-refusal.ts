import type { UsageBudget } from '../types/budget';

/** The code of a prompt refused by a blocking budget at its limit (plan 16, B-26, D-12). */
export const USAGE_BUDGET_EXCEEDED = 'USAGE_BUDGET_EXCEEDED';

/** What a refusal by budget says, read from its `params`. */
export interface BudgetRefusal {
  readonly budget: Pick<UsageBudget, 'scope' | 'folder' | 'period' | 'unit'>;
  readonly spent: string;
  readonly limit: string;

  /** When the period turns, ISO 8601 — what the refusal lasts until. */
  readonly resetsAt: string;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function oneOf<T extends string>(value: unknown, choices: readonly T[]): T | null {
  return choices.find((choice) => choice === value) ?? null;
}

/**
 * The refusal's `params` as the composer shows them (S-111) — or `null` for a shape this build does
 * not know, which is then said by its plain message.
 */
export function refusalOf(params: Readonly<Record<string, unknown>>): BudgetRefusal | null {
  const scope = oneOf(params['scope'], ['user', 'folder'] as const);
  const period = oneOf(params['period'], ['day', 'month'] as const);
  const unit = oneOf(params['unit'], ['usd', 'tokens'] as const);
  const spent = text(params['spent']);
  const limit = text(params['limit']);
  const resetsAt = text(params['resetsAt']);

  if (
    scope === null ||
    period === null ||
    unit === null ||
    spent === null ||
    limit === null ||
    resetsAt === null
  ) {
    return null;
  }

  return {
    budget: { scope, folder: text(params['folder']), period, unit },
    spent,
    limit,
    resetsAt,
  };
}
