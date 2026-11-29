import { create } from 'zustand';

import type { UsageBudget } from '../types/budget';

/** What the panel of a budget is open on: a new one, one being edited, or nothing. */
export type BudgetEditing =
  { readonly kind: 'new' } | { readonly kind: 'edit'; readonly budget: UsageBudget } | null;

export interface BudgetEditorState {
  readonly editing: BudgetEditing;
  openNew(): void;
  openEdit(budget: UsageBudget): void;
  close(): void;
}

/**
 * Whether the panel to create or edit a budget is open (plan 16, B-28) — outside the tab, so the
 * palette's "Usage: new budget" opens it from any tab of the screen (D-33).
 */
export const useBudgetEditor = create<BudgetEditorState>((set) => ({
  editing: null,
  openNew: () => {
    set({ editing: { kind: 'new' } });
  },
  openEdit: (budget) => {
    set({ editing: { kind: 'edit', budget } });
  },
  close: () => {
    set({ editing: null });
  },
}));
