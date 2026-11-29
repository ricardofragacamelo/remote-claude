import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { BUDGETS_TAB } from '../lib/budget-help';
import { refusalOf } from '../lib/budget-refusal';
import { amountText, budgetName } from '../lib/budget-view';
import { DEFAULT_USAGE_SEARCH } from '../lib/usage-search';

/** An instant in the browser's own zone — where the person is reading the refusal. */
function localInstant(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
    Date.parse(iso),
  );
}

/**
 * Why a prompt was refused by a budget, in the composer (plan 16, B-27, S-111): which budget, what
 * was spent of what limit, until when — in local time — and the way to the budgets, where it can be
 * raised, turned into a warning or deleted. A refusal of a shape this build does not know is said by
 * its plain message.
 */
export function BudgetRefusal({
  messageKey,
  params,
}: {
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const refusal = refusalOf(params);
  const locale = i18n.language;

  return (
    <>
      {refusal === null
        ? t(messageKey, params)
        : t('usage.budget.refusal', {
            budget: budgetName(refusal.budget, t),
            spent: amountText(refusal.spent, refusal.budget.unit, locale, t),
            limit: amountText(refusal.limit, refusal.budget.unit, locale, t),
            resetsAt: localInstant(refusal.resetsAt, locale),
          })}{' '}
      <Link
        to="/usage"
        search={{ ...DEFAULT_USAGE_SEARCH, tab: BUDGETS_TAB }}
        className="underline underline-offset-4"
      >
        {t('usage.budget.refusalLink')}
      </Link>
    </>
  );
}
