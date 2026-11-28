import { useId, useState } from 'react';
import type { RefObject } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { IconButton } from '@/shared/components/IconButton';
import { useSearchDraft } from '@/shared/hooks/useSearchDraft';
import {
  chipsOf,
  fromLocalInput,
  hasFilters,
  PERIODS,
  toLocalInput,
  withFilter,
  withPeriod,
} from '../lib/log-filter';
import type { ChipKey, Period } from '../lib/log-filter';
import { LEVEL_KEYS } from '../lib/log-levels';
import { LOG_LEVELS } from '../lib/logs-search';
import type { LogLevel, LogsSearch } from '../lib/logs-search';
import type { LogFacet, LogFacets } from '../types/logs';

const PERIOD_KEYS: Readonly<Record<Period, string>> = {
  last15m: 'diagnostics.logs.periodLast15m',
  lastHour: 'diagnostics.logs.periodLastHour',
  sinceRestart: 'diagnostics.logs.periodSinceRestart',
};

const CHIP_KEYS: Readonly<Record<ChipKey, string>> = {
  traceId: 'diagnostics.logs.chipTrace',
  sessionId: 'diagnostics.logs.chipSession',
  userId: 'diagnostics.logs.chipUser',
};

/** The prefix that is every operation of the engine's edge (D-17) — the lines `engine.*`. */
const ENGINE_OPS = 'engine.';

export interface LogFiltersProps {
  readonly search: LogsSearch;
  readonly facets: LogFacets | undefined;

  /** Where `/` puts the focus. */
  readonly searchInput?: RefObject<HTMLInputElement | null>;
  onSearch(next: LogsSearch, options?: { readonly replace?: boolean }): void;
  now(): Date;
}

/** The options of a selector from its facet: everything, then each value with its count. */
function facetOptions(
  facets: readonly LogFacet[] | undefined,
  selected: string | undefined,
  all: string,
  label: (facet: LogFacet) => string,
): { value: string; label: string }[] {
  const values = facets ?? [];
  const known = selected === undefined || values.some((facet) => facet.value === selected);
  const options = values.map((facet) => ({ value: facet.value, label: label(facet) }));

  return [
    { value: '', label: all },
    ...(known ? [] : [{ value: selected, label: selected }]),
    ...options,
  ];
}

/**
 * The filter bar of the logs (plan 18, B-18), every part of it in the address: the lowest level and
 * a choice of levels; the module and the operation from selectors with how many lines carry each —
 * nobody types a technical name (S-65); the period, by a shortcut or from and to, checked as typed;
 * the terms, with `!` to leave out; and the ids the view is narrowed to as chips.
 */
export function LogFilters({
  search,
  facets,
  searchInput,
  onSearch,
  now,
}: LogFiltersProps): React.JSX.Element {
  const { t } = useTranslation();
  const hintId = useId();
  // The terms reach the address once the typing settles, replacing it: a step of the back button
  // per keystroke would make the button useless.
  const terms = useSearchDraft(search.q, (q) => {
    onSearch(withFilter(search, 'q', q), { replace: true });
  });
  const count = (facet: LogFacet): string =>
    t('diagnostics.logs.facetOption', { value: facet.value, count: facet.count });
  const engineOps = (facets?.ops ?? []).some((facet) => facet.value.startsWith(ENGINE_OPS));
  const ops = facetOptions(facets?.ops, search.op, t('diagnostics.logs.allOps'), count);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <FilterSelect
          label={t('diagnostics.logs.minLevel')}
          value={search.level ?? ''}
          options={[
            { value: '', label: t('diagnostics.logs.anyLevel') },
            ...LOG_LEVELS.map((level) => ({ value: level, label: t(LEVEL_KEYS[level]) })),
          ]}
          onChange={(value) => {
            onSearch(withFilter(search, 'level', value === '' ? undefined : (value as LogLevel)));
          }}
        />
        <FilterSelect
          label={t('diagnostics.logs.module')}
          value={search.module ?? ''}
          options={facetOptions(
            facets?.modules,
            search.module,
            t('diagnostics.logs.allModules'),
            count,
          )}
          onChange={(value) => {
            onSearch(withFilter(search, 'module', value));
          }}
        />
        <FilterSelect
          label={t('diagnostics.logs.op')}
          value={search.op ?? ''}
          options={
            engineOps
              ? [
                  ops[0] as (typeof ops)[number],
                  { value: ENGINE_OPS, label: t('diagnostics.logs.engineOps') },
                  ...ops.slice(1),
                ]
              : ops
          }
          onChange={(value) => {
            onSearch(withFilter(search, 'op', value));
          }}
        />
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <label className="flex flex-col gap-1 text-ui-sm">
            {t('diagnostics.logs.terms')}
            <input
              ref={searchInput}
              type="search"
              className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
              aria-describedby={hintId}
              value={terms.draft}
              onChange={(event) => {
                terms.setDraft(event.target.value);
              }}
            />
          </label>
          <span id={hintId} className="text-ui-xs text-muted-foreground">
            {t('diagnostics.logs.termsHint')}
          </span>
        </div>
      </div>
      <LevelToggles search={search} facets={facets} onSearch={onSearch} />
      <PeriodFilter search={search} onSearch={onSearch} now={now} />
      <Chips search={search} onSearch={onSearch} />
    </div>
  );
}

/** The levels a view keeps exactly — each a toggle, with how many lines carry it. */
function LevelToggles({
  search,
  facets,
  onSearch,
}: Pick<LogFiltersProps, 'search' | 'facets' | 'onSearch'>): React.JSX.Element {
  const { t } = useTranslation();
  const chosen = search.levels ?? [];

  return (
    <div
      role="group"
      aria-label={t('diagnostics.logs.onlyLevels')}
      className="flex flex-wrap gap-1"
    >
      {LOG_LEVELS.map((level) => {
        const pressed = chosen.includes(level);
        const lines = facets?.levels.find((facet) => facet.value === level)?.count;
        const next = pressed ? chosen.filter((each) => each !== level) : [...chosen, level];

        return (
          <button
            key={level}
            type="button"
            aria-pressed={pressed}
            className="inline-flex min-h-touch items-center gap-1 rounded-full border border-border px-3 text-ui-sm aria-pressed:bg-accent aria-pressed:text-accent-foreground md:min-h-7"
            onClick={() => {
              onSearch(withFilter(search, 'levels', next.length === 0 ? undefined : next));
            }}
          >
            {lines === undefined
              ? t(LEVEL_KEYS[level])
              : t('diagnostics.logs.facetOption', { value: t(LEVEL_KEYS[level]), count: lines })}
          </button>
        );
      })}
    </div>
  );
}

/** The period: a shortcut, or from and to — from has to come before to, said as it is typed. */
function PeriodFilter({
  search,
  onSearch,
  now,
}: Pick<LogFiltersProps, 'search' | 'onSearch' | 'now'>): React.JSX.Element {
  const { t } = useTranslation();
  const errorId = useId();
  const [draft, setDraft] = useState({
    from: toLocalInput(search.from),
    to: toLocalInput(search.to),
  });
  const [seen, setSeen] = useState({ from: search.from, to: search.to });

  // The address changed under the fields — a shortcut, the back button, "clear filters".
  if (seen.from !== search.from || seen.to !== search.to) {
    setSeen({ from: search.from, to: search.to });
    setDraft({ from: toLocalInput(search.from), to: toLocalInput(search.to) });
  }

  const from = fromLocalInput(draft.from);
  const to = fromLocalInput(draft.to);
  const inverted = from !== undefined && to !== undefined && Date.parse(from) > Date.parse(to);

  const change = (field: 'from' | 'to', value: string): void => {
    const next = { ...draft, [field]: value };
    const nextFrom = fromLocalInput(next.from);
    const nextTo = fromLocalInput(next.to);
    setDraft(next);

    if (
      nextFrom === undefined ||
      nextTo === undefined ||
      Date.parse(nextFrom) <= Date.parse(nextTo)
    ) {
      onSearch({ ...search, from: nextFrom, to: nextTo });
    }
  };

  return (
    <fieldset className="flex flex-wrap items-end gap-3">
      <legend className="sr-only">{t('diagnostics.logs.period')}</legend>
      <div
        role="group"
        aria-label={t('diagnostics.logs.periodShortcuts')}
        className="flex flex-wrap gap-1"
      >
        {PERIODS.map((period) => (
          <button
            key={period}
            type="button"
            className="inline-flex min-h-touch items-center rounded-md border border-border px-2 text-ui-sm hover:bg-accent md:min-h-7"
            onClick={() => {
              onSearch(withPeriod(search, period, now()));
            }}
          >
            {t(PERIOD_KEYS[period])}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('diagnostics.logs.from')}
        <input
          type="datetime-local"
          className="h-10 rounded-lg border border-border bg-transparent px-2 text-ui md:h-8"
          value={draft.from}
          aria-invalid={inverted}
          aria-describedby={inverted ? errorId : undefined}
          onChange={(event) => {
            change('from', event.target.value);
          }}
        />
      </label>
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('diagnostics.logs.to')}
        <input
          type="datetime-local"
          className="h-10 rounded-lg border border-border bg-transparent px-2 text-ui md:h-8"
          value={draft.to}
          aria-invalid={inverted}
          aria-describedby={inverted ? errorId : undefined}
          onChange={(event) => {
            change('to', event.target.value);
          }}
        />
      </label>
      {inverted && (
        <p id={errorId} role="alert" className="text-ui-sm text-destructive">
          {t('diagnostics.logs.periodInverted')}
        </p>
      )}
    </fieldset>
  );
}

/** The ids the view is narrowed to, each a chip that takes itself out — and "clear filters". */
function Chips({
  search,
  onSearch,
}: Pick<LogFiltersProps, 'search' | 'onSearch'>): React.JSX.Element | null {
  const { t } = useTranslation();
  const chips = chipsOf(search);

  if (!hasFilters(search)) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <span
          key={chip.key}
          className="inline-flex items-center gap-1 rounded-full border border-border pl-2 text-ui-sm"
        >
          <span className="font-code">{t(CHIP_KEYS[chip.key], { value: chip.value })}</span>
          <IconButton
            icon={X}
            label={t('diagnostics.logs.removeChip', { value: chip.value })}
            onClick={() => {
              onSearch(withFilter(search, chip.key, undefined));
            }}
          />
        </span>
      ))}
      <button
        type="button"
        className="inline-flex min-h-touch items-center rounded-md px-2 text-ui-sm underline underline-offset-4 md:min-h-7"
        onClick={() => {
          onSearch({});
        }}
      >
        {t('diagnostics.logs.clearFilters')}
      </button>
    </div>
  );
}
