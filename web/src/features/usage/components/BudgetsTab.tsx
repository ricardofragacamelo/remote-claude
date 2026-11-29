import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { LearnMore } from '@/shared/components/LearnMore';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { Button } from '@/shared/components/ui/button';
import { useBudgetCommands } from '../hooks/useBudgetCommands';
import { useDeleteWithUndo } from '../hooks/useDeleteWithUndo';
import { useBudgetRows, useBudgetZone } from '../hooks/useBudgets';
import { BUDGET_HELP } from '../lib/budget-help';
import { budgetName, filterRows, NO_BUDGET_FILTERS } from '../lib/budget-view';
import type { BudgetFilters } from '../lib/budget-view';
import { useBudgetEditor } from '../store/budget-editor.store';
import type { BudgetRow, UsageBudget } from '../types/budget';
import { BudgetItem } from './BudgetItem';
import { UsageEmptyState } from './UsageEmptyState';

/** The choices of the two filters — keys named in full for the i18n check. */
const SCOPES = [
  ['all', 'usage.budget.filterAll'],
  ['user', 'usage.budget.scopeUser'],
  ['folder', 'usage.budget.scopeFolder'],
] as const;

const STATES = [
  ['all', 'usage.budget.filterAll'],
  ['within', 'usage.budget.stateWithin'],
  ['near', 'usage.budget.stateNear'],
  ['exceeded', 'usage.budget.stateExceeded'],
] as const;

/**
 * The budgets tab of the usage screen (plan 16, B-28, B-29): the budgets with where each stands, the
 * filters by scope and by state, the way to a new one — and, before the first, the empty state that
 * teaches what a budget is for.
 */
export function BudgetsTab(): React.JSX.Element {
  const { t } = useTranslation();
  const budgets = useBudgetRows();
  const zone = useBudgetZone();
  const { openNew, openEdit } = useBudgetEditor();
  const [filters, setFilters] = useState<BudgetFilters>(NO_BUDGET_FILTERS);
  const remove = useDeleteWithUndo();

  useBudgetCommands({
    rows: budgets.rows,
    nameOf: (budget) => budgetName(budget, t),
    edit: openEdit,
    remove,
  });

  const ready = !budgets.isLoading && budgets.error === null;

  return (
    <section aria-label={t('usage.tab.budgets')} className="flex flex-col gap-4">
      <BudgetToolbar filters={filters} onFilters={setFilters} onNew={openNew} />
      <LoadStatus
        isLoading={budgets.isLoading}
        loadingLabel={t('usage.budget.loading')}
        error={budgets.error}
        onRetry={budgets.retry}
        rows={3}
      />
      {/* Before the first budget: what one is for, and the way to make it (B-29). */}
      {ready && budgets.rows.length === 0 && (
        <UsageEmptyState
          title={t('usage.budget.emptyTitle')}
          description={t('usage.budget.emptyBody')}
          actionLabel={t('usage.budget.emptyAction')}
          onAction={openNew}
        >
          <LearnMore section={BUDGET_HELP.what} topic={t('usage.topic.budgets')} />
        </UsageEmptyState>
      )}
      {ready && budgets.rows.length > 0 && (
        <BudgetList
          rows={filterRows(budgets.rows, filters)}
          zone={zone}
          onEdit={openEdit}
          onDelete={remove}
          onClearFilters={() => {
            setFilters(NO_BUDGET_FILTERS);
          }}
        />
      )}
    </section>
  );
}

/** What the toolbar of the tab is given. */
interface BudgetToolbarProps {
  readonly filters: BudgetFilters;
  onFilters(filters: BudgetFilters): void;
  onNew(): void;
}

/** The filters, and the button of a new budget. */
function BudgetToolbar({ filters, onFilters, onNew }: BudgetToolbarProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-wrap items-end gap-3">
      <FilterSelect
        label={t('usage.budget.filterScope')}
        value={filters.scope}
        options={SCOPES.map(([value, key]) => ({ value, label: t(key) }))}
        onChange={(scope) => {
          onFilters({ ...filters, scope: scope as BudgetFilters['scope'] });
        }}
      />
      <FilterSelect
        label={t('usage.budget.filterState')}
        value={filters.state}
        options={STATES.map(([value, key]) => ({ value, label: t(key) }))}
        onChange={(state) => {
          onFilters({ ...filters, state: state as BudgetFilters['state'] });
        }}
      />
      <Button className="ml-auto" onClick={onNew}>
        <Plus className="size-4" aria-hidden />
        {t('usage.budget.new')}
      </Button>
    </div>
  );
}

/** The budgets the filters keep — or, when they keep none, the way to clear them. */
function BudgetList({
  rows,
  zone,
  onEdit,
  onDelete,
  onClearFilters,
}: {
  readonly rows: readonly BudgetRow[];
  readonly zone: string;
  onEdit(budget: UsageBudget): void;
  onDelete(budget: UsageBudget): void;
  onClearFilters(): void;
}): React.JSX.Element {
  const { t } = useTranslation();

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="text-ui-sm text-muted-foreground">{t('usage.budget.noMatch')}</p>
        <Button variant="outline" onClick={onClearFilters}>
          {t('usage.budget.clearFilters')}
        </Button>
      </div>
    );
  }

  return (
    <>
      <ul className="flex flex-col gap-3" aria-label={t('usage.budget.listLabel')}>
        {rows.map((row) => (
          <BudgetItem
            key={row.budget.id}
            row={row}
            timeZone={zone}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </ul>
      <LearnMore section={BUDGET_HELP.soft} topic={t('usage.topic.budgetLimit')} />
    </>
  );
}
