import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { SearchField } from '@/shared/components/SearchField';
import { cn } from '@/shared/lib/utils';
import { DEVICE_FILTERS } from '../lib/devices-search';
import type { DeviceFilter, DeviceSort } from '../lib/devices-search';

const FILTER_KEYS: Readonly<Record<DeviceFilter, string>> = {
  active: 'devices.filter.active',
  pending: 'devices.filter.pending',
  approved: 'devices.filter.approved',
  inactive: 'devices.filter.inactive',
  revoked: 'devices.filter.revoked',
  all: 'devices.filter.all',
};

const SORT_KEYS: Readonly<Record<DeviceSort, string>> = {
  lastSeen: 'devices.toolbar.sortLastSeen',
  name: 'devices.toolbar.sortName',
  registered: 'devices.toolbar.sortRegistered',
};

export interface DeviceFiltersProps {
  readonly status: DeviceFilter;
  readonly q: string;
  readonly sort: DeviceSort;

  /** Holds the search field — where `/` puts the focus (B-23). */
  readonly searchBox?: RefObject<HTMLDivElement | null>;
  onStatus(status: DeviceFilter): void;
  onQuery(q: string): void;
  onSort(sort: DeviceSort): void;
}

/**
 * The state chips, the search and the order (plan 17, B-17). A chip is a toggle button — one of
 * them is always pressed —, since the list below is one, filtered, never a panel per chip.
 */
export function DeviceFilters({
  status,
  q,
  sort,
  searchBox,
  onStatus,
  onQuery,
  onSort,
}: DeviceFiltersProps): React.JSX.Element {
  const { t } = useTranslation();
  const sorts = (Object.keys(SORT_KEYS) as DeviceSort[]).map((value) => ({
    value,
    label: t(SORT_KEYS[value]),
  }));

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t('devices.filter.label')} className="flex flex-wrap gap-1">
        {DEVICE_FILTERS.map((candidate) => (
          <button
            key={candidate}
            type="button"
            aria-pressed={status === candidate}
            className={cn(
              'flex min-h-touch items-center rounded-full border border-border px-3 text-sm md:min-h-8',
              status === candidate ? 'bg-accent font-medium' : 'hover:bg-muted',
            )}
            onClick={() => {
              onStatus(candidate);
            }}
          >
            {t(FILTER_KEYS[candidate])}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div ref={searchBox}>
          <SearchField label={t('devices.toolbar.search')} value={q} onChange={onQuery} />
        </div>
        <FilterSelect
          label={t('devices.toolbar.sort')}
          value={sort}
          options={sorts}
          onChange={(value) => {
            onSort(value as DeviceSort);
          }}
        />
      </div>
    </div>
  );
}
