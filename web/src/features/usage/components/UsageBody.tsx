import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { Button } from '@/shared/components/ui/button';
import { SidePanel } from '@/shared/components/SidePanel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { useRegistry } from '@/shared/hooks/useRegistry';
import type { UsageRead } from '../hooks/usage-read';
import { BUDGETS_TAB } from '../lib/budget-help';
import { hasFilters } from '../lib/usage-search';
import { usageTabs } from '../lib/usage-tabs';
import type { UsageTab } from '../lib/usage-tabs';
import type { UsageView } from '../lib/usage-view';
import type { UsageSubject, UsageSummary } from '../types/usage';
import { UsageBreakdown } from './UsageBreakdown';
import { UsageCards } from './UsageCards';
import { UsageDetailPanel } from './UsageDetailPanel';
import { UsageEnginePanels } from './UsageEnginePanels';
import { UsageOverview } from './UsageOverview';
import { UsageSummaryFooter } from './UsageSummaryFooter';

export interface UsageBodyProps {
  readonly view: UsageView;
  readonly summary: UsageRead<UsageSummary>;
  readonly timeZone: string | null;
  onOpenSettings(): void;
  readonly detail: UsageSubject | undefined;
  onCloseDetail(): void;
  reportsCost(engine: string | null): boolean;
  openWorkbench(): void;
}

/**
 * Whether nothing was ever counted — not this month, not with any filter: the first visit. A budget
 * can be made before the first turn: the budgets tab still shows (B-28).
 */
function neverUsed(summary: UsageSummary | undefined, view: UsageView): boolean {
  return (
    summary !== undefined &&
    view.search.tab !== BUDGETS_TAB &&
    !hasFilters(view.search) &&
    summary.cards.month.totals.turns === 0 &&
    summary.cards.month.previous.turns === 0 &&
    summary.totals.turns === 0
  );
}

/**
 * The body of the usage screen: the cards and what is counted, the engines' notices, the tabs and the
 * detail beside them — or, before the first turn, the empty state that teaches where usage comes from
 * and leads to the workbench (B-22).
 */
export function UsageBody({
  view,
  summary,
  timeZone,
  onOpenSettings,
  detail,
  onCloseDetail,
  reportsCost,
  openWorkbench,
}: UsageBodyProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <UsageCards summary={summary} rate={view.rate} reportsCost={view.reportsCost} />
        {timeZone !== null && <UsageEnginePanels placement="notice" timeZone={timeZone} />}
        {timeZone !== null && (
          <UsageSummaryFooter
            summary={summary.data}
            timeZone={timeZone}
            onChangeZone={onOpenSettings}
          />
        )}
        {neverUsed(summary.data, view) ? (
          <EmptyState
            title={t('usage.empty.title')}
            description={t('usage.empty.body')}
            action={
              <Button variant="outline" className="mt-2 self-start" onClick={openWorkbench}>
                {t('usage.empty.action')}
              </Button>
            }
          />
        ) : (
          <UsageTabs view={view} />
        )}
      </div>
      {detail !== undefined && timeZone !== null && (
        <SidePanel label={t('usage.detail.label')} onClose={onCloseDetail} className="max-w-sm">
          <UsageDetailPanel
            key={JSON.stringify(detail)}
            subject={detail}
            onClose={onCloseDetail}
            timeZone={timeZone}
            rate={view.rate}
            reportsCost={reportsCost}
          />
        </SidePanel>
      )}
    </div>
  );
}

/** The tabs of the screen — the ones declared here and any a later phase registered (B-05). */
function UsageTabs({ view }: { readonly view: UsageView }): React.JSX.Element {
  const { t } = useTranslation();
  const tabs = useRegistry(usageTabs);

  return (
    <Tabs
      value={view.search.tab}
      onValueChange={(tab) => {
        view.onSearch({ ...view.search, tab });
      }}
      className="flex flex-col gap-4"
    >
      <TabsList aria-label={t('usage.tab.label')} className="h-auto flex-wrap md:h-header">
        {tabs.map((tab) => (
          <TabsTrigger key={tab.id} value={tab.id}>
            <tab.icon className="mr-1 inline size-4" aria-hidden />
            {t(tab.labelKey)}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.id} value={tab.id}>
          {tab.id === view.search.tab && <TabBody tab={tab} view={view} />}
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** What one tab shows: its own body, a breakdown, or the overview. */
function TabBody({
  tab,
  view,
}: {
  readonly tab: UsageTab;
  readonly view: UsageView;
}): React.JSX.Element {
  if (tab.Body !== undefined) {
    return <tab.Body view={view} />;
  }

  return tab.dimension === undefined ? (
    <UsageOverview view={view} />
  ) : (
    <UsageBreakdown key={tab.dimension} view={view} dimension={tab.dimension} />
  );
}
