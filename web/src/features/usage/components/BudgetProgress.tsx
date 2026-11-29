import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { amountText, budgetName, STATE_FILL, STATE_LOOK } from '../lib/budget-view';
import type { BudgetStanding, UsageBudget } from '../types/budget';

export interface BudgetProgressProps {
  readonly budget: UsageBudget;
  readonly standing: BudgetStanding;
}

/**
 * Where a budget stands (plan 16, B-28, S-112): a bar a screen reader reads as one —
 * `role="progressbar"` with its value, and the amounts in words —, the percentage and the amounts in
 * text, and the state by an icon and a word as well as by colour. Past the limit the bar is full and
 * the number says by how much.
 */
export function BudgetProgress({ budget, standing }: BudgetProgressProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const look = STATE_LOOK[standing.state];
  const amounts = t('usage.budget.amounts', {
    percent: standing.percent,
    spent: amountText(standing.spent, budget.unit, i18n.language, t),
    limit: amountText(budget.limit, budget.unit, i18n.language, t),
  });
  const state = t(look.labelKey);

  return (
    <div className="flex flex-col gap-1">
      <div
        role="progressbar"
        aria-label={budgetName(budget, t)}
        aria-valuemin={0}
        aria-valuemax={Math.max(100, standing.percent)}
        aria-valuenow={standing.percent}
        aria-valuetext={t('usage.budget.progressText', { amounts, state })}
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn('h-full rounded-full', STATE_FILL[standing.state])}
          style={{ width: `${String(Math.min(100, standing.percent))}%` }}
        />
      </div>
      <p className="flex flex-wrap items-center gap-x-2 text-ui-sm">
        <span className={cn('inline-flex items-center gap-1 font-ui-strong', look.tone)}>
          <look.icon className="size-4" aria-hidden />
          {state}
        </span>
        <span>{amounts}</span>
      </p>
    </div>
  );
}
