import { ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { RowMenu } from '@/shared/components/RowMenu';
import { SelectableTableRow } from '@/shared/components/SelectableTableRow';
import { agoFrom } from '@/shared/lib/relative-time';
import { formatCount, formatPercent } from '../lib/usage-format';
import { rowView } from '../lib/usage-rows';
import type { RowActionContext } from '../lib/usage-rows';
import type { UsageOrder, UsageSort } from '../lib/usage-search';
import type { UsageDimension, UsageRate, UsageRow } from '../types/usage';
import { UsageMoney } from './UsageMoney';
import { UsageRowPrimary } from './UsageRowPrimary';

/** One column of a breakdown: what it orders by, and its header's key. */
interface Column {
  readonly sort: UsageSort;
  readonly labelKey: string;
  readonly numeric: boolean;
}

/** Every column of a breakdown, each one sortable (B-17) — keys named in full for the i18n check. */
const COLUMNS: readonly Column[] = [
  { sort: 'name', labelKey: 'usage.table.name', numeric: false },
  { sort: 'turns', labelKey: 'usage.table.turns', numeric: true },
  { sort: 'inputTokens', labelKey: 'usage.table.input', numeric: true },
  { sort: 'outputTokens', labelKey: 'usage.table.output', numeric: true },
  { sort: 'cacheReadTokens', labelKey: 'usage.table.cacheRead', numeric: true },
  { sort: 'cacheWriteTokens', labelKey: 'usage.table.cacheWrite', numeric: true },
  { sort: 'cacheHit', labelKey: 'usage.table.cacheHit', numeric: true },
  { sort: 'cost', labelKey: 'usage.table.cost', numeric: true },
  { sort: 'averageCost', labelKey: 'usage.table.averageCost', numeric: true },
  { sort: 'lastActivity', labelKey: 'usage.table.lastActivity', numeric: false },
];

/** What a row of the table and of the list are both given. */
export interface UsageRowsProps {
  readonly rows: readonly UsageRow[];
  readonly dimension: UsageDimension;
  readonly actions: RowActionContext;
  readonly rate: UsageRate | null;

  /** Whether the agent of a row reports a cost. */
  reportsCost(engine: string | null): boolean;
  readonly timeZone: string;
}

export interface UsageBreakdownTableProps extends UsageRowsProps {
  readonly sort: UsageSort;
  readonly order: UsageOrder;
  onSort(sort: UsageSort): void;
  readonly caption: string;
}

/**
 * The dense table of a breakdown, from `md` up (B-17, S-77): every column sortable by its header,
 * the order said by `aria-sort`, and the actions of each row behind its `⋯` and its right click.
 */
export function UsageBreakdownTable({
  sort,
  order,
  onSort,
  caption,
  ...rows
}: UsageBreakdownTableProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-ui-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            {COLUMNS.map((column) => (
              <SortableHeader
                key={column.sort}
                column={column}
                sort={sort}
                order={order}
                onSort={onSort}
              />
            ))}
            <th scope="col" className="p-2">
              <span className="sr-only">{t('usage.table.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.rows.map((row) => (
            <TableRow key={row.key} row={row} {...rows} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A header that orders the table by its column, saying how it is ordered now. */
function SortableHeader({
  column,
  sort,
  order,
  onSort,
}: {
  readonly column: Column;
  readonly sort: UsageSort;
  readonly order: UsageOrder;
  onSort(sort: UsageSort): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const current = column.sort === sort;
  const Arrow = order === 'asc' ? ArrowUp : ArrowDown;
  const ariaSort = order === 'asc' ? 'ascending' : 'descending';

  return (
    <th
      scope="col"
      aria-sort={current ? ariaSort : 'none'}
      className={column.numeric ? 'p-2 text-right' : 'p-2'}
    >
      <button
        type="button"
        className="inline-flex min-h-touch items-center gap-1 whitespace-nowrap hover:text-foreground md:min-h-0"
        onClick={() => {
          onSort(column.sort);
        }}
      >
        {t(column.labelKey)}
        {current && <Arrow className="size-3" aria-hidden />}
      </button>
    </th>
  );
}

/** One row of the table. */
function TableRow({
  row,
  dimension,
  actions,
  rate,
  reportsCost,
  timeZone,
}: UsageRowsProps & { readonly row: UsageRow }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const view = rowView(row, dimension, { ...actions, locale, timeZone, t });
  const count = (value: number | undefined): string =>
    value === undefined ? t('usage.table.none') : formatCount(value, locale);
  const reported = reportsCost(row.engine);
  const menu = t('usage.row.menu', { name: view.name.short });

  return (
    // The same actions by a right click on the row as by its `⋯` (B-17).
    <SelectableTableRow ariaLabel={menu} actions={view.actions}>
      <th scope="row" className="max-w-64 p-2 text-left font-normal">
        <UsageRowPrimary
          view={view}
          className="max-w-full truncate text-left underline-offset-4 hover:underline"
        >
          {view.name.short}
        </UsageRowPrimary>
      </th>
      <td className="p-2 text-right">{formatCount(row.totals.turns, locale)}</td>
      <td className="p-2 text-right">{count(row.totals.tokens.inputTokens)}</td>
      <td className="p-2 text-right">{count(row.totals.tokens.outputTokens)}</td>
      <td className="p-2 text-right">{count(row.totals.tokens.cacheReadTokens)}</td>
      <td className="p-2 text-right">{count(row.totals.tokens.cacheWriteTokens)}</td>
      <td className="p-2 text-right">
        {row.cacheHitPercent === null
          ? t('usage.table.none')
          : formatPercent(row.cacheHitPercent, locale)}
      </td>
      <td className="p-2 text-right">
        <UsageMoney costUsd={row.totals.costUsd} rate={rate} reported={reported} />
      </td>
      <td className="p-2 text-right">
        <UsageMoney costUsd={row.averageCostUsd} rate={null} reported={reported} />
      </td>
      <td className="p-2 whitespace-nowrap">{agoFrom(row.lastActivityAt, new Date(), locale)}</td>
      <td className="p-2">
        <RowMenu label={menu} actions={view.actions} />
      </td>
    </SelectableTableRow>
  );
}
