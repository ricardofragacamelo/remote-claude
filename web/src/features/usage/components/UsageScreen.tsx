import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ScreenFrame } from '@/shared/components/ScreenFrame';
import type { ScreenShortcut } from '@/shared/components/HelpPanel';
import { useRegistry } from '@/shared/hooks/useRegistry';
import { useCostReporting } from '../hooks/useCostReporting';
import { useUsageCommands } from '../hooks/useUsageCommands';
import { useUsageExport } from '../hooks/useUsageExport';
import { useUsageFacets, useUsageSummary } from '../hooks/useUsageReads';
import { useUsageSettings } from '../hooks/useUsageSettings';
import { BUDGETS_TAB, budgetHelp } from '../lib/budget-help';
import { usageScreenHelp } from '../lib/usage-help';
import { usagePanels } from '../lib/usage-panels';
import { rangeOf, rangeProblem, todayIn } from '../lib/usage-period';
import { DEFAULT_USAGE_SEARCH } from '../lib/usage-search';
import { DEFAULT_USAGE_TAB } from '../lib/usage-tabs';
import type { UsageSearch } from '../lib/usage-search';
import type { UsageNavigation, UsageSearchChange, UsageView } from '../lib/usage-view';
import { useBudgetEditor } from '../store/budget-editor.store';
import type { UsageQuery, UsageSubject } from '../types/usage';
import { BudgetEditor } from './BudgetEditor';
import { UsageActiveFilters } from './UsageActiveFilters';
import { UsageBody } from './UsageBody';
import { UsageExportMenu, UsageExportStatus } from './UsageExport';
import { UsageFilters } from './UsageFilters';
import { PeriodProblem } from './UsagePeriodProblem';
import { UsageSettingsDialog } from './UsageSettingsDialog';

export interface UsageScreenProps {
  readonly search: UsageSearch;
  readonly onSearch: UsageSearchChange;
  readonly navigation: UsageNavigation & {
    /** The workbench — where the first prompt is sent from. */
    openWorkbench(): void;
  };

  /** The session or conversation whose detail is open beside the screen, if any. */
  readonly detail?: UsageSubject | undefined;
  onCloseDetail(): void;

  /** The screen's shortcuts, from the registry, for its help to list. */
  readonly shortcuts: readonly ScreenShortcut[];
}

/** The query of the search, once the zone is known — `null` for a period that cannot be asked. */
function queryOf(
  search: UsageSearch,
  timeZone: string | null,
): {
  readonly query: UsageQuery | null;
  readonly cards: UsageQuery | null;
  readonly range: { readonly from: string; readonly to: string };
} {
  const today = todayIn(timeZone ?? 'UTC');
  const range = rangeOf(search, today);
  const filters = { models: search.model ?? [], folder: search.folder };

  if (timeZone === null) {
    return { query: null, cards: null, range };
  }

  const fallback = rangeOf(DEFAULT_USAGE_SEARCH, today);
  const valid = rangeProblem(range) === null;

  return {
    query: valid ? { ...range, timeZone, ...filters } : null,
    // The cards are today, the last 7 days and this month whatever the period: an invalid period
    // never empties them.
    cards: { ...(valid ? range : fallback), timeZone, ...filters },
    range,
  };
}

/**
 * "Usage and cost" (plan 16, F2): how much the agents cost, where and with what. The heading with
 * the export, the filters and their chips, the three cards with the engines' notices and what is
 * counted, the tabs — the overview with the chart, and the breakdowns —, and the detail of a session
 * or a conversation beside them. Everything that can be a link is one (S-06, S-75).
 */
export function UsageScreen({
  search,
  onSearch,
  navigation,
  detail,
  onCloseDetail,
  shortcuts,
}: UsageScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const settings = useUsageSettings();
  const cost = useCostReporting();
  const panels = useRegistry(usagePanels);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { query, cards, range } = useMemo(
    () => queryOf(search, settings.timeZone),
    [search, settings.timeZone],
  );
  const summary = useUsageSummary(cards);
  const facets = useUsageFacets(query);
  const exporter = useUsageExport(query);
  const extra = useMemo(
    () => [
      ...usageScreenHelp(t),
      ...budgetHelp(t),
      ...panels.flatMap((panel) => panel.help?.(t) ?? []),
    ],
    [t, panels],
  );

  useUsageCommands({
    canExport: query !== null,
    exportAs: exporter.run,
    toggleTable: () => {
      onSearch({
        ...search,
        tab: DEFAULT_USAGE_TAB,
        table: search.table === true ? undefined : true,
      });
    },
    openSettings: () => {
      setSettingsOpen(true);
    },
    newBudget: () => {
      onSearch({ ...search, tab: BUDGETS_TAB });
      useBudgetEditor.getState().openNew();
    },
  });

  const view: UsageView = {
    search,
    onSearch,
    query,
    rate: settings.rate,
    reportsCost: cost.any,
    navigation,
  };
  const problem = rangeProblem(range);

  return (
    <ScreenFrame
      title={t('usage.screen.title')}
      purpose={t('usage.screen.purpose')}
      help="usage.help"
      shortcuts={shortcuts}
      extra={extra}
      actions={<UsageExportMenu exporter={exporter} />}
    >
      <UsageExportStatus exporter={exporter} />
      {settings.timeZone !== null && (
        <UsageFilters
          search={search}
          onSearch={onSearch}
          facets={facets}
          range={range}
          timeZone={settings.timeZone}
        />
      )}
      <UsageActiveFilters search={search} onSearch={onSearch} range={range} />
      {problem !== null && search.preset === 'custom' && <PeriodProblem problem={problem} />}
      <UsageBody
        view={view}
        summary={summary}
        timeZone={settings.timeZone}
        onOpenSettings={() => {
          setSettingsOpen(true);
        }}
        detail={detail}
        onCloseDetail={onCloseDetail}
        reportsCost={cost.reports}
        openWorkbench={navigation.openWorkbench}
      />
      <BudgetEditor />
      {settings.timeZone !== null && (
        <UsageSettingsDialog
          open={settingsOpen}
          onClose={() => {
            setSettingsOpen(false);
          }}
          settings={settings}
          zone={settings.timeZone}
        />
      )}
    </ScreenFrame>
  );
}
