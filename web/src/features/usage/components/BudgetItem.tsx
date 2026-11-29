import { Bell, BellOff, Pencil, ShieldBan, Trash2, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { RowActionsMenu } from '@/shared/components/RowActionsMenu';
import { RowMenu } from '@/shared/components/RowMenu';
import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import { ContextMenu, ContextMenuTrigger } from '@/shared/components/ui/context-menu';
import { budgetName } from '../lib/budget-view';
import { formatInstant } from '../lib/usage-format';
import type { BudgetRow, UsageBudget } from '../types/budget';
import { BudgetProgress } from './BudgetProgress';

export interface BudgetItemProps {
  readonly row: BudgetRow;
  readonly timeZone: string;
  onEdit(budget: UsageBudget): void;
  onDelete(budget: UsageBudget): void;
}

/** The actions of a budget — the same behind its `⋯`, its right click and the palette. */
function actionsOf(
  budget: UsageBudget,
  onEdit: (budget: UsageBudget) => void,
  onDelete: (budget: UsageBudget) => void,
): readonly SelectionBarAction[] {
  return [
    {
      id: 'edit',
      labelKey: 'usage.budget.edit',
      icon: Pencil,
      available: () => true,
      run: () => {
        onEdit(budget);
      },
    },
    {
      id: 'delete',
      labelKey: 'usage.budget.delete',
      icon: Trash2,
      available: () => true,
      run: () => {
        onDelete(budget);
      },
    },
  ];
}

/**
 * One budget of the list (plan 16, B-28): its name, where it stands, what it does at the limit,
 * whether it pushes, and when its period turns — the actions behind its `⋯` and its right click.
 */
export function BudgetItem({
  row,
  timeZone,
  onEdit,
  onDelete,
}: BudgetItemProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { budget, standing } = row;
  const name = budgetName(budget, t);
  const actions = actionsOf(budget, onEdit, onDelete);
  const menu = t('usage.budget.menu', { name });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <li className="flex flex-col gap-2 rounded-lg border border-border p-3" aria-label={name}>
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 text-ui font-ui-strong break-words">{name}</h3>
            <RowMenu label={menu} actions={actions} />
          </div>
          {standing === null ? (
            <p className="text-ui-sm text-muted-foreground">{t('usage.budget.noStanding')}</p>
          ) : (
            <BudgetProgress budget={budget} standing={standing} />
          )}
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-ui-sm text-muted-foreground">
            <li className="inline-flex items-center gap-1">
              {budget.mode === 'block' ? (
                <ShieldBan className="size-4" aria-hidden />
              ) : (
                <TriangleAlert className="size-4" aria-hidden />
              )}
              {t(budget.mode === 'block' ? 'usage.budget.modeBlock' : 'usage.budget.modeNotify')}
            </li>
            <li className="inline-flex items-center gap-1">
              {budget.push ? (
                <Bell className="size-4" aria-hidden />
              ) : (
                <BellOff className="size-4" aria-hidden />
              )}
              {t(budget.push ? 'usage.budget.pushOn' : 'usage.budget.pushOff')}
            </li>
            <li>{t('usage.budget.thresholds', { thresholds: budget.thresholds.join(' · ') })}</li>
            {standing !== null && (
              <li>
                {t('usage.budget.resetsAt', {
                  when: formatInstant(standing.resetsAt, i18n.language, timeZone),
                })}
              </li>
            )}
          </ul>
        </li>
      </ContextMenuTrigger>
      <RowActionsMenu ariaLabel={menu} actions={actions} />
    </ContextMenu>
  );
}
