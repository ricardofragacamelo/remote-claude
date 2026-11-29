import type { BudgetAct, BudgetFact, BudgetFactPage } from '../types/budget-facts';
import { fetchAccountFacts } from './account-facts.service';
import type { AccountFactDto } from './account-facts.service';

/** How many units of the trail make a dollar: it keeps a dollar limit in billionths. */
const NANOS_PER_DOLLAR = 1_000_000_000;

const ACTS: Readonly<Record<string, BudgetAct>> = {
  'usage.budgetCreated': 'created',
  'usage.budgetUpdated': 'updated',
  'usage.budgetDeleted': 'deleted',
};

function oneOf<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.find((choice) => choice === value) ?? fallback;
}

/** A limit of the trail in the budget's unit: billionths of a dollar become dollars. */
function limitIn(value: unknown, unit: 'usd' | 'tokens'): string | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return null;
  }

  return unit === 'usd' ? String(Number(value) / NANOS_PER_DOLLAR) : value;
}

/** A change to a budget as the screen knows it — what it was, of which budget, and the limits. */
function toBudgetFact(event: AccountFactDto): BudgetFact | null {
  const act = ACTS[event.kind];

  if (act === undefined) {
    return null;
  }

  const details = event.details ?? {};
  const unit = oneOf(details['unit'], ['usd', 'tokens'] as const, 'usd');
  const folder = details['folder'];

  return {
    id: event.id,
    act,
    scope: oneOf(details['scope'], ['user', 'folder'] as const, 'user'),
    folder: typeof folder === 'string' ? folder : null,
    period: oneOf(details['period'], ['day', 'month'] as const, 'day'),
    unit,
    limit: limitIn(details['limit'], unit),
    limitBefore: limitIn(details['limitBefore'], unit),
    mode: oneOf(details['mode'], ['notify', 'block'] as const, 'notify'),
    at: event.at,
  };
}

/**
 * One page of the changes to the caller's usage budgets, newest first — `GET
 * /audit-events?kind=usage.budget` (plan 16, B-24, S-123).
 */
export function fetchBudgetFacts(cursor: string | null): Promise<BudgetFactPage> {
  return fetchAccountFacts('usage.budget', cursor, toBudgetFact);
}
