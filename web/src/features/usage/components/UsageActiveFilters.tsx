import type { TFunction } from 'i18next';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { folderName } from '@/shared/lib/folder-name';
import { formatDay } from '../lib/usage-format';
import type { DayRange } from '../lib/usage-period';
import { DEFAULT_USAGE_SEARCH, hasFilters, withoutFilters } from '../lib/usage-search';
import type { UsageSearch } from '../lib/usage-search';
import type { UsageSearchChange } from '../lib/usage-view';
import { GRANULARITY_KEYS, PRESET_KEYS } from './UsageFilters';

/** One active filter: what it says, and the search without it. */
interface Chip {
  readonly id: string;
  readonly label: string;
  readonly without: UsageSearch;
}

/** Every filter in effect beyond the defaults, each removable on its own. */
function chipsOf(search: UsageSearch, range: DayRange, locale: string, t: TFunction): Chip[] {
  const period =
    search.preset === 'custom'
      ? t('usage.filter.chipRange', {
          from: formatDay(range.from, locale),
          to: formatDay(range.to, locale),
        })
      : t(PRESET_KEYS[search.preset]);
  const chips: Chip[] = [];

  if (search.preset !== DEFAULT_USAGE_SEARCH.preset) {
    chips.push({
      id: 'period',
      label: period,
      without: { ...search, preset: DEFAULT_USAGE_SEARCH.preset, from: undefined, to: undefined },
    });
  }

  const models = search.model ?? [];

  for (const model of models) {
    const rest = models.filter((each) => each !== model);
    chips.push({
      id: `model:${model}`,
      label: model,
      without: { ...search, model: rest.length === 0 ? undefined : rest },
    });
  }

  if (search.folder !== undefined) {
    chips.push({
      id: 'folder',
      label: folderName(search.folder),
      without: { ...search, folder: undefined },
    });
  }

  if (search.granularity !== undefined) {
    chips.push({
      id: 'granularity',
      label: t(GRANULARITY_KEYS[search.granularity]),
      without: { ...search, granularity: undefined },
    });
  }

  return chips;
}

/**
 * The filters in effect, at the top, each one removable by its own `×` — and "clear filters", always
 * there while any is (plan 16, B-18).
 */
export function UsageActiveFilters({
  search,
  onSearch,
  range,
}: {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;
  readonly range: DayRange;
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation();

  if (!hasFilters(search)) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul aria-label={t('usage.filter.active')} className="flex flex-wrap gap-1">
        {chipsOf(search, range, i18n.language, t).map((chip) => (
          <li
            key={chip.id}
            className="flex items-center gap-1 rounded-full border border-border pl-3 text-ui-sm"
          >
            <span className="max-w-48 truncate">{chip.label}</span>
            <IconButton
              icon={X}
              label={t('usage.filter.remove', { filter: chip.label })}
              onClick={() => {
                onSearch(chip.without);
              }}
            />
          </li>
        ))}
      </ul>
      <Button
        variant="outline"
        className="md:h-8"
        onClick={() => {
          onSearch(withoutFilters(search));
        }}
      >
        {t('usage.filter.clear')}
      </Button>
    </div>
  );
}
