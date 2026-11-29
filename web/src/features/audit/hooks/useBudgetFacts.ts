import { fetchBudgetFacts } from '../services/budget-facts.service';
import type { BudgetFact } from '../types/budget-facts';
import { useAccountFacts } from './useAccountFacts';
import type { AccountFacts } from './useAccountFacts';

/** The keys of the facts in the cache. */
export const budgetFactKeys = { all: ['audit', 'budgetFacts'] as const };

/** The changes to the usage budgets — newest first, paged by cursor, held in the cache (S-123). */
export function useBudgetFacts(): AccountFacts<BudgetFact> {
  return useAccountFacts(budgetFactKeys.all, fetchBudgetFacts);
}
