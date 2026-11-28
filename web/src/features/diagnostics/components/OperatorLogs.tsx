import { useTranslation } from 'react-i18next';

import { Sheet, SheetContent, SheetTitle } from '@/shared/components/ui/sheet';
import { useClock } from '@/shared/hooks/useClock';
import { useIsDesktop } from '@/shared/hooks/useMediaQuery';
import { useLogFacets } from '../hooks/useLogFacets';
import { useLogsView } from '../hooks/useLogsView';
import type { LogsView } from '../hooks/useLogsView';
import type { LogsSearch } from '../lib/logs-search';
import type { LogCapabilities } from '../types/logs';
import { BackendLevelControl } from './BackendLevelControl';
import { BrowserDebugControl } from './BrowserDebugControl';
import { LineDetailPane } from './LineDetailPane';
import { LogFilters } from './LogFilters';
import { LogListBar } from './LogListBar';
import { LogsBody } from './LogsBody';
import { LogsToolbar } from './LogsToolbar';
import { TraceDrawer } from './TraceDrawer';

export interface OperatorLogsProps {
  readonly search: LogsSearch;
  onSearch(next: LogsSearch, options?: { readonly replace?: boolean }): void;
  readonly viewLink: string;
  readonly capabilities: LogCapabilities;
}

/**
 * The viewer of the backend's log, for the operator (plan 18, B-16…B-23): the actions, the filters
 * (in a sheet under `md`), the levels, the bar of the list, the list in its four states, the opened
 * line, and the chain of a trace in a drawer.
 */
export function OperatorLogs({
  search,
  onSearch,
  viewLink,
  capabilities,
}: OperatorLogsProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const desktop = useIsDesktop();
  const view = useLogsView({ search, onSearch, viewLink, desktop });
  const facets = useLogFacets(view.filter, true);
  const now = useClock(view.mode === 'relative');
  const filters = (
    <LogFilters
      search={search}
      facets={facets}
      searchInput={view.searchInput}
      onSearch={onSearch}
      now={() => new Date()}
    />
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <LogsToolbar view={view} desktop={desktop} />
      {desktop ? (
        filters
      ) : (
        <Sheet open={view.filtersOpen} onOpenChange={view.setFiltersOpen}>
          <SheetContent
            side="bottom"
            aria-describedby={undefined}
            className="max-h-dvh overflow-y-auto"
            onOpenAutoFocus={(event) => {
              // The filters open on their search — what "/" asks for, and the field most used.
              event.preventDefault();
              view.searchInput.current?.focus();
            }}
          >
            <SheetTitle>{t('diagnostics.logs.filters')}</SheetTitle>
            {filters}
          </SheetContent>
        </Sheet>
      )}
      {view.levelsOpen && (
        <div className="grid gap-4 rounded-lg border border-border p-4 md:grid-cols-2">
          {capabilities.logLevel !== undefined && (
            <BackendLevelControl
              state={capabilities.logLevel}
              locale={i18n.language}
              select={view.levelSelect}
            />
          )}
          <BrowserDebugControl locale={i18n.language} />
        </div>
      )}
      <LogListBar
        buffer={capabilities.buffer}
        locale={i18n.language}
        trimmed={view.query.view.trimmed}
        tail={view.tail}
      />
      <LogsBody
        view={view}
        search={search}
        clock={{ mode: view.mode, locale: i18n.language, now: new Date(now) }}
        onSearch={onSearch}
      />
      <LineDetailPane
        entry={view.expandedEntry}
        desktop={desktop}
        onCopy={view.copier.copy}
        onClose={view.closeLine}
      />
      <Feedback view={view} />
      <TraceDrawer
        traceId={view.traceId}
        locale={i18n.language}
        mode={view.mode}
        onClose={() => {
          view.openTrace(null);
        }}
        onFilter={(traceId) => {
          view.openTrace(null);
          onSearch({ ...search, traceId });
        }}
      />
    </div>
  );
}

/** What the last copy and the last export came to — said, never a button that seemed to do nothing. */
function Feedback({ view }: { readonly view: LogsView }): React.JSX.Element {
  const { t } = useTranslation();
  const { copier, exporter } = view;

  return (
    <div className="flex flex-col gap-1 text-ui-sm">
      <p role="status" className="text-muted-foreground">
        {copier.state === 'copied' && t('diagnostics.logs.copied')}
        {copier.state === 'failed' && t('diagnostics.logs.copyFailed')}
        {exporter.saved !== null && t('diagnostics.logs.exported', { name: exporter.saved })}
      </p>
      {exporter.error !== null && (
        <p role="alert" className="text-destructive">
          {t(exporter.error.messageKey, exporter.error.params)}
        </p>
      )}
    </div>
  );
}
