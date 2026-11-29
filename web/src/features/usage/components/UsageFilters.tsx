import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { rangeProblem, USAGE_PRESETS } from '../lib/usage-period';
import type { DayRange, UsagePreset } from '../lib/usage-period';
import { USAGE_GRANULARITIES } from '../lib/usage-search';
import type { UsageGranularity, UsageSearch } from '../lib/usage-search';
import type { UsageSearchChange } from '../lib/usage-view';
import type { UsageFacets } from '../types/usage';
import { PeriodProblem } from './UsagePeriodProblem';

/** The label of each preset — named in full, for the i18n check. */
export const PRESET_KEYS: Readonly<Record<UsagePreset, string>> = {
  today: 'usage.preset.today',
  yesterday: 'usage.preset.yesterday',
  '7d': 'usage.preset.last7Days',
  '30d': 'usage.preset.last30Days',
  month: 'usage.preset.month',
  lastMonth: 'usage.preset.lastMonth',
  custom: 'usage.preset.custom',
};

/** The label of each granularity — and of the backend's own choice. */
export const GRANULARITY_KEYS: Readonly<Record<UsageGranularity | 'auto', string>> = {
  auto: 'usage.filter.granularityAuto',
  day: 'usage.filter.granularityDay',
  week: 'usage.filter.granularityWeek',
  month: 'usage.filter.granularityMonth',
};

export interface UsageFiltersProps {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;
  readonly facets: UsageFacets;

  /** The days the period filter names now. */
  readonly range: DayRange;
  readonly timeZone: string;
}

/**
 * The filters of the screen (plan 16, B-18): the period by preset or by two days — written in the
 * user's zone, which the fields say —, the models and the folder offered by the facets, and the
 * granularity of the chart. All of it is the URL's search (S-75); a custom period is checked as it
 * is typed, before anything is asked (S-76).
 */
export function UsageFilters({
  search,
  onSearch,
  facets,
  range,
  timeZone,
}: UsageFiltersProps): React.JSX.Element {
  const { t } = useTranslation();
  const presets = USAGE_PRESETS.map((preset) => ({ value: preset, label: t(PRESET_KEYS[preset]) }));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect
          label={t('usage.filter.period')}
          value={search.preset}
          options={presets}
          onChange={(value) => {
            const preset = value as UsagePreset;
            onSearch(
              preset === 'custom'
                ? { ...search, preset, from: range.from, to: range.to }
                : { ...search, preset, from: undefined, to: undefined },
            );
          }}
        />
        <FilterSelect
          label={t('usage.filter.granularity')}
          value={search.granularity ?? 'auto'}
          options={(['auto', ...USAGE_GRANULARITIES] as const).map((each) => ({
            value: each,
            label: t(GRANULARITY_KEYS[each]),
          }))}
          onChange={(value) => {
            onSearch({
              ...search,
              granularity: value === 'auto' ? undefined : (value as UsageGranularity),
            });
          }}
        />
        <FolderFilter search={search} onSearch={onSearch} folders={facets.folders} />
      </div>
      {search.preset === 'custom' && (
        <CustomPeriod
          key={`${range.from}:${range.to}`}
          range={range}
          timeZone={timeZone}
          onApply={(next) => {
            onSearch({ ...search, preset: 'custom', from: next.from, to: next.to });
          }}
        />
      )}
      <ModelFilter search={search} onSearch={onSearch} models={facets.models} />
    </div>
  );
}

/**
 * The two days of a custom period, kept as typed until "apply": a period out of order or past the
 * ceiling is said inline and never sent (S-76).
 */
function CustomPeriod({
  range,
  timeZone,
  onApply,
}: {
  readonly range: DayRange;
  readonly timeZone: string;
  onApply(range: DayRange): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(range);
  const complete = draft.from !== '' && draft.to !== '';
  const problem = complete ? rangeProblem(draft) : null;
  const changed = draft.from !== range.from || draft.to !== range.to;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <DayField
          label={t('usage.filter.from', { timeZone })}
          value={draft.from}
          onChange={(from) => {
            setDraft({ ...draft, from });
          }}
        />
        <DayField
          label={t('usage.filter.to', { timeZone })}
          value={draft.to}
          onChange={(to) => {
            setDraft({ ...draft, to });
          }}
        />
        <Button
          variant="outline"
          className="md:h-8"
          disabled={!complete || problem !== null || !changed}
          onClick={() => {
            onApply(draft);
          }}
        >
          {t('usage.filter.apply')}
        </Button>
      </div>
      {problem !== null && <PeriodProblem problem={problem} />}
    </div>
  );
}

function DayField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  onChange(value: string): void;
}): React.JSX.Element {
  const id = useId();

  return (
    <div className="flex flex-col gap-1 text-ui-sm">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
      />
    </div>
  );
}

/**
 * The folder, picked from the folders of the period — typed to search them, and taken once it is one
 * of them; cleared, it filters by none.
 */
function FolderFilter({
  search,
  onSearch,
  folders,
}: {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;
  readonly folders: readonly string[];
}): React.JSX.Element {
  const { t } = useTranslation();
  const listId = useId();
  const [draft, setDraft] = useState(search.folder ?? '');
  const [seen, setSeen] = useState(search.folder);

  // The URL changed under the field — a chip removed, "clear filters": the field follows it.
  if (seen !== search.folder) {
    setSeen(search.folder);
    setDraft(search.folder ?? '');
  }

  return (
    <label className="flex min-w-48 flex-1 flex-col gap-1 text-ui-sm md:max-w-md">
      {t('usage.filter.folder')}
      <input
        list={listId}
        placeholder={t('usage.filter.folderAll')}
        className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
        value={draft}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);

          if (next === '' || folders.includes(next)) {
            onSearch({ ...search, folder: next === '' ? undefined : next });
          }
        }}
      />
      <datalist id={listId}>
        {folders.map((folder) => (
          <option key={folder} value={folder} />
        ))}
      </datalist>
    </label>
  );
}

/** The models of the period, any number of them pressed — none pressed is every model. */
function ModelFilter({
  search,
  onSearch,
  models,
}: {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;
  readonly models: readonly string[];
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const chosen = search.model ?? [];
  const offered = [...new Set([...models, ...chosen])];

  if (offered.length === 0) {
    return null;
  }

  const toggle = (model: string): void => {
    const next = chosen.includes(model)
      ? chosen.filter((each) => each !== model)
      : [...chosen, model];
    onSearch({ ...search, model: next.length === 0 ? undefined : next });
  };

  return (
    <div
      role="group"
      aria-label={t('usage.filter.models')}
      className="flex flex-wrap items-center gap-1"
    >
      <span className="text-ui-sm text-muted-foreground">{t('usage.filter.models')}</span>
      {offered.map((model) => (
        <button
          key={model}
          type="button"
          aria-pressed={chosen.includes(model)}
          className={cn(
            'min-h-touch rounded-full border border-border px-3 text-ui-sm hover:bg-accent md:min-h-7',
            chosen.includes(model) && 'bg-accent text-accent-foreground',
          )}
          onClick={() => {
            toggle(model);
          }}
        >
          {model}
        </button>
      ))}
    </div>
  );
}
