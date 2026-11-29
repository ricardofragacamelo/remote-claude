import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { STATUS_BAR_ITEM } from '@/shared/components/StatusBarButton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { cn } from '@/shared/lib/utils';
import { useBudgetRows } from '../hooks/useBudgets';
import { BUDGETS_TAB } from '../lib/budget-help';
import { amountText, budgetName, STATE_LOOK, tightest } from '../lib/budget-view';
import { moneyText } from '../lib/usage-format';
import { DEFAULT_USAGE_SEARCH } from '../lib/usage-search';
import type { BudgetRow } from '../types/budget';

/** One line of the tooltip: a budget, its percentage, its amounts and its state. */
function lineOf(row: BudgetRow, locale: string, t: ReturnType<typeof useTranslation>['t']): string {
  const name = budgetName(row.budget, t);

  if (row.standing === null) {
    return name;
  }

  return t('usage.budgetStatus.line', {
    name,
    percent: row.standing.percent,
    spent: amountText(row.standing.spent, row.budget.unit, locale, t),
    limit: amountText(row.budget.limit, row.budget.unit, locale, t),
    state: t(STATE_LOOK[row.standing.state].labelKey),
  });
}

/**
 * The budgets in the status bar (plan 16, B-27, S-110): what was spent today and the percentage of
 * the budget closest to its limit — its state by a colour token **and** an icon —, every budget in
 * the tooltip, and the budgets tab a click away. Not there while there is no budget.
 */
export function BudgetStatusItem(): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { rows, todayCostUsd } = useBudgetRows();
  const top = tightest(rows);

  if (top === null) {
    return null;
  }

  const look = STATE_LOOK[top.standing.state];
  const today = moneyText(todayCostUsd, i18n.language, t);
  const label = t('usage.budgetStatus.label', {
    today,
    name: budgetName(top.budget, t),
    percent: top.standing.percent,
    state: t(look.labelKey),
  });

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={STATUS_BAR_ITEM}
          onClick={() => {
            void navigate({ to: '/usage', search: { ...DEFAULT_USAGE_SEARCH, tab: BUDGETS_TAB } });
          }}
        >
          <span>{today}</span>
          <look.icon className={cn('size-3.5', look.tone)} aria-hidden />
          <span>{t('usage.budgetStatus.percent', { percent: top.standing.percent })}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent>
        <p className="font-ui-strong">{t('usage.budgetStatus.today', { today })}</p>
        <ul>
          {rows.map((row) => (
            <li key={row.budget.id}>{lineOf(row, i18n.language, t)}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
