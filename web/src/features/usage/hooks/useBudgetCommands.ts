import { Pencil, Trash2 } from 'lucide-react';

import { useCommands } from '@/features/commands';
import type { BudgetRow, UsageBudget } from '../types/budget';

/** What the commands of the budgets act on. */
export interface BudgetCommandsInput {
  readonly rows: readonly BudgetRow[];
  nameOf(budget: UsageBudget): string;
  edit(budget: UsageBudget): void;
  remove(budget: UsageBudget): void;
}

/**
 * The actions of each budget from the palette (plan 16, B-28) — "Usage: edit budget — Daily
 * budget", "Usage: delete budget — …" —, the same as its row's menu and its right click, registered
 * while the budgets tab is on screen.
 */
export function useBudgetCommands({ rows, nameOf, edit, remove }: BudgetCommandsInput): void {
  useCommands(
    rows.flatMap(({ budget }) => {
      const labelParams = { name: nameOf(budget) };

      return [
        {
          id: `usage.editBudget.${budget.id}`,
          labelKey: 'usage.command.editBudget',
          labelParams,
          category: 'preferences' as const,
          icon: Pencil,
          run: () => {
            edit(budget);
          },
        },
        {
          id: `usage.deleteBudget.${budget.id}`,
          labelKey: 'usage.command.deleteBudget',
          labelParams,
          category: 'preferences' as const,
          icon: Trash2,
          run: () => {
            remove(budget);
          },
        },
      ];
    }),
  );
}
