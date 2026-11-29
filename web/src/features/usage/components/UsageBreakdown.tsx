import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { ListStatus } from '@/shared/components/ListStatus';
import { LoadMore } from '@/shared/components/LoadMore';
import { RowMenu } from '@/shared/components/RowMenu';
import { SearchField } from '@/shared/components/SearchField';
import { Button } from '@/shared/components/ui/button';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';
import { useSearchDraft } from '@/shared/hooks/useSearchDraft';
import { useUsageBreakdown } from '../hooks/useUsagePages';
import { useCostReporting } from '../hooks/useCostReporting';
import { formatCount } from '../lib/usage-format';
import { rowView } from '../lib/usage-rows';
import { hasFilters, withoutFilters } from '../lib/usage-search';
import type { UsageOrder, UsageSearch, UsageSort } from '../lib/usage-search';
import type { UsageView } from '../lib/usage-view';
import type { UsageDimension, UsageQuery } from '../types/usage';
import { UsageBreakdownTable } from './UsageBreakdownTable';
import type { UsageRowsProps } from './UsageBreakdownTable';
import { UsageMoney } from './UsageMoney';
import { UsageRowPrimary } from './UsageRowPrimary';

/** The caption of each dimension's table — named in full, for the i18n check. */
const CAPTIONS: Readonly<Record<UsageDimension, string>> = {
  folder: 'usage.table.captionFolder',
  session: 'usage.table.captionSession',
  conversation: 'usage.table.captionConversation',
  model: 'usage.table.captionModel',
};

/**
 * The order after pressing the header of `sort`: the other way round for the column already in use;
 * names A to Z and numbers biggest first for a new one.
 */
function nextOrder(search: UsageSearch, sort: UsageSort): UsageOrder {
  if (sort === search.sort) {
    return search.order === 'asc' ? 'desc' : 'asc';
  }

  return sort === 'name' ? 'asc' : 'desc';
}

export interface UsageBreakdownProps {
  readonly view: UsageView;
  readonly dimension: UsageDimension;
}

/**
 * One breakdown tab (plan 16, B-17): the search by name, the rows — a dense table from `md`, a list
 * with the essentials below it (S-86) — in their four states, and "load more" by the cursor. The
 * order and the search are in the URL (S-75).
 */
export function UsageBreakdown({ view, dimension }: UsageBreakdownProps): React.JSX.Element {
  const { t } = useTranslation();
  const { search, onSearch } = view;
  // The text goes to the address once it settles, in place: a step of the back button per word
  // would make the button useless.
  const settle = (q: string | undefined): void => {
    onSearch({ ...search, q }, { replace: true });
  };
  const { draft, setDraft } = useSearchDraft(search.q, settle);

  return (
    <div className="flex flex-col gap-3">
      <div className="md:max-w-sm">
        <SearchField label={t('usage.table.search')} value={draft} onChange={setDraft} />
      </div>
      {view.query === null ? null : (
        <BreakdownRows view={view} query={view.query} dimension={dimension} />
      )}
    </div>
  );
}

/** The rows of a breakdown, once there is a period to ask for. */
function BreakdownRows({
  view,
  query,
  dimension,
}: UsageBreakdownProps & { readonly query: UsageQuery }): React.JSX.Element {
  const { t } = useTranslation();
  const cost = useCostReporting();
  const { search, onSearch } = view;
  const paged = useUsageBreakdown(query, {
    dimension,
    q: search.q,
    sort: search.sort,
    order: search.order,
  });
  const rows = paged.pages?.flatMap((page) => page.rows) ?? [];
  const narrowed = search.q !== undefined || hasFilters(search);
  const settled = !paged.isLoading && paged.error === null;
  const props: UsageRowsProps = {
    rows,
    dimension,
    actions: { search, onSearch, navigation: view.navigation },
    rate: view.rate,
    reportsCost: cost.reports,
    timeZone: query.timeZone,
  };

  return (
    <>
      <ListStatus
        isLoading={paged.isLoading}
        loadingLabel={t('usage.table.loading')}
        error={paged.error}
        onRetry={paged.reload}
        isEmpty={rows.length === 0 && !narrowed}
        emptyTitle={t('usage.table.emptyTitle')}
        emptyDescription={t('usage.table.emptyBody')}
        rows={8}
      />
      {settled && rows.length === 0 && narrowed && (
        <FilteredEmpty
          onClear={() => {
            onSearch({ ...withoutFilters(search), q: undefined });
          }}
        />
      )}
      {rows.length > 0 && <RowsView rows={props} search={search} onSearch={onSearch} />}
      <LoadMore
        hasMore={paged.hasMore}
        isLoading={paged.isLoadingMore}
        error={paged.moreError}
        onLoadMore={paged.loadMore}
        label={t('usage.table.more')}
        loadingLabel={t('usage.table.moreLoading')}
      />
    </>
  );
}

/** The rows: a dense table from `md`, a list with the essentials below it (S-86). */
function RowsView({
  rows,
  search,
  onSearch,
}: {
  readonly rows: UsageRowsProps;
  readonly search: UsageSearch;
  readonly onSearch: UsageView['onSearch'];
}): React.JSX.Element {
  const isDesktop = useIsDesktop();
  const { t } = useTranslation();

  return isDesktop ? (
    <UsageBreakdownTable
      {...rows}
      caption={t(CAPTIONS[rows.dimension])}
      sort={search.sort}
      order={search.order}
      onSort={(sort) => {
        onSearch({ ...search, sort, order: nextOrder(search, sort) });
      }}
    />
  ) : (
    <UsageBreakdownList {...rows} />
  );
}

/** A search or filters that left no row — and the way back to every row of the period. */
function FilteredEmpty({ onClear }: { onClear(): void }): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <EmptyState
      title={t('usage.table.filteredTitle')}
      description={t('usage.table.filteredBody')}
      action={
        <Button variant="outline" className="mt-2 self-start" onClick={onClear}>
          {t('usage.filter.clear')}
        </Button>
      }
    />
  );
}

/**
 * Below `md` the table becomes a list with the essentials — the name, the cost and the turns —, and
 * the rest is in the detail and behind the `⋯` (S-86).
 */
export function UsageBreakdownList({
  rows,
  dimension,
  actions,
  rate,
  reportsCost,
  timeZone,
}: UsageRowsProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;

  return (
    <ul aria-label={t('usage.table.listLabel')} className="flex flex-col divide-y divide-border">
      {rows.map((row) => {
        const view = rowView(row, dimension, { ...actions, locale, timeZone, t });

        return (
          <li key={row.key} className="flex items-center gap-2 py-2">
            <UsageRowPrimary
              view={view}
              className="flex min-h-touch min-w-0 flex-1 flex-col items-start text-left"
            >
              <span className="max-w-full truncate text-ui">{view.name.short}</span>
              <span className="flex flex-wrap gap-x-3 text-ui-sm text-muted-foreground">
                <UsageMoney
                  costUsd={row.totals.costUsd}
                  rate={rate}
                  reported={reportsCost(row.engine)}
                />
                <span>
                  {t('usage.table.turnsCount', { turns: formatCount(row.totals.turns, locale) })}
                </span>
              </span>
            </UsageRowPrimary>
            <RowMenu
              label={t('usage.row.menu', { name: view.name.short })}
              actions={view.actions}
            />
          </li>
        );
      })}
    </ul>
  );
}
