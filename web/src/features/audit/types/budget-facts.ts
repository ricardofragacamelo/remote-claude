/** What was done to a usage budget, as the trail recorded it (plan 16, B-24, D-13). */
export type BudgetAct = 'created' | 'updated' | 'deleted';

/** One change to a usage budget — before it held, with the limit before and after. */
export interface BudgetFact {
  readonly id: string;
  readonly act: BudgetAct;
  readonly scope: 'user' | 'folder';
  readonly folder: string | null;
  readonly period: 'day' | 'month';
  readonly unit: 'usd' | 'tokens';

  /** The limit after the change, in the budget's unit — dollars or tokens, as a decimal string. */
  readonly limit: string | null;

  /** The limit before it — `null` for a budget just created. */
  readonly limitBefore: string | null;
  readonly mode: 'notify' | 'block';

  /** ISO 8601. */
  readonly at: string;
}

/** One page of the facts, and the cursor of the next — opaque, and `null` on the last. */
export interface BudgetFactPage {
  readonly facts: readonly BudgetFact[];
  readonly nextCursor: string | null;
}
