import { ChevronsDownUp, ChevronsUpDown, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import type { SettingsViewState } from '../hooks/useSettingsView';
import { SETTING_FILTERS } from '../types/installation-settings';
import type { SettingFilter } from '../types/installation-settings';

export interface SettingsToolbarProps {
  readonly state: SettingsViewState;
  /** How many variables the search and the filter leave. */
  readonly shown: number;
  readonly total: number;
}

const CONTROL =
  'h-10 rounded-lg border border-border bg-background text-ui md:h-8 focus-visible:outline-2 focus-visible:outline-ring';

/**
 * Finding a variable among a few hundred (S-85, S-86, S-138, S-139): a search by name, variable and
 * explanation, a filter by state, class or origin, opening and closing every group — and how many the
 * list shows now.
 */
export function SettingsToolbar({ state, shown, total }: SettingsToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-ui-sm lg:min-w-80">
          {t('installationSettings.toolbar.search')}
          <span className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              className={`${CONTROL} w-full pl-9 pr-3`}
              placeholder={t('installationSettings.toolbar.searchPlaceholder')}
              value={state.query}
              onChange={(event) => {
                state.setQuery(event.target.value);
              }}
            />
          </span>
        </label>
        <label className="flex flex-col gap-1 text-ui-sm lg:w-64">
          {t('installationSettings.toolbar.filter')}
          <select
            className={`${CONTROL} px-3`}
            value={state.filter}
            onChange={(event) => {
              state.setFilter(event.target.value as SettingFilter);
            }}
          >
            {SETTING_FILTERS.map((filter) => (
              <option key={filter} value={filter}>
                {t(`installationSettings.filter.${filter}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={state.narrowed} onClick={state.openAll}>
            <ChevronsUpDown className="size-4" aria-hidden />
            {t('installationSettings.toolbar.openAll')}
          </Button>
          <Button size="sm" variant="outline" disabled={state.narrowed} onClick={state.closeAll}>
            <ChevronsDownUp className="size-4" aria-hidden />
            {t('installationSettings.toolbar.closeAll')}
          </Button>
        </div>
      </div>
      <p className="text-ui-xs text-muted-foreground" aria-live="polite">
        {state.narrowed
          ? t('installationSettings.toolbar.shown', { shown, total })
          : t('installationSettings.toolbar.total', { total })}
      </p>
    </div>
  );
}
