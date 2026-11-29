import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { amountText, budgetName } from '@/features/usage';
import { useBudgetFacts } from '../hooks/useBudgetFacts';
import type { BudgetAct, BudgetFact } from '../types/budget-facts';
import { FactSection } from './FactSection';
import type { FactSectionKeys, FactView } from './FactSection';

/** Named as literals, so the orphan check can see that the catalogue entries are in use. */
const KEYS: FactSectionKeys = {
  title: 'audit.budgets.title',
  description: 'audit.budgets.description',
  loading: 'audit.budgets.loading',
  emptyTitle: 'audit.budgets.emptyTitle',
  emptyDescription: 'audit.budgets.emptyDescription',
  loadMore: 'audit.budgets.loadMore',
  loadingMore: 'audit.budgets.loadingMore',
};

/** What each change is called — named in full for the i18n check. */
const ACTS: Readonly<Record<BudgetAct, string>> = {
  created: 'audit.budgetAct.created',
  updated: 'audit.budgetAct.updated',
  deleted: 'audit.budgetAct.deleted',
};

const MODES = { notify: 'audit.budgets.modeNotify', block: 'audit.budgets.modeBlock' } as const;

/**
 * "Usage budgets" — every budget created, changed or deleted, recorded before it held (plan 16, D-13,
 * S-123): which budget, the limit before and after, what it does at the limit, and when.
 */
export function BudgetFacts(): React.JSX.Element {
  const facts = useBudgetFacts();
  const { t, i18n } = useTranslation();

  return (
    <FactSection
      keys={KEYS}
      facts={facts}
      view={(fact) => budgetFactView(fact, i18n.language, t)}
    />
  );
}

/** The limit of a change: the new one, from the old one to it, or none the trail kept. */
function limitText(fact: BudgetFact, amount: (value: string) => string, t: TFunction): string {
  if (fact.limit === null) {
    return '';
  }

  return fact.limitBefore === null || fact.limitBefore === fact.limit
    ? t('audit.budgets.limit', { limit: amount(fact.limit) })
    : t('audit.budgets.limitChange', {
        before: amount(fact.limitBefore),
        after: amount(fact.limit),
      });
}

/** One change to a budget: what was done, to which budget, the limit and the mode. */
function budgetFactView(fact: BudgetFact, locale: string, t: TFunction): FactView {
  const act = t(ACTS[fact.act]);
  const name = budgetName(fact, t);
  const limit = limitText(fact, (value) => amountText(value, fact.unit, locale, t), t);

  return {
    title: act,
    label: (at) => t('audit.budgets.row', { act, name, at }),
    body: (
      <>
        <span className="text-ui-sm break-all">{name}</span>
        <span className="text-ui-sm">
          {limit} {t(MODES[fact.mode])}
        </span>
      </>
    ),
  };
}
