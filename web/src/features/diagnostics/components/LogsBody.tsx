import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { LearnMore } from '@/shared/components/LearnMore';
import { LoadStatus } from '@/shared/components/LoadStatus';
import type { LogsView } from '../hooks/useLogsView';
import { hasFilters } from '../lib/log-filter';
import { LOGS_HELP } from '../lib/logs-help';
import type { LogsSearch } from '../lib/logs-search';
import { LogList } from './LogList';
import type { RowClock } from './LogLine';

export interface LogsBodyProps {
  readonly view: LogsView;
  readonly search: LogsSearch;
  readonly clock: RowClock;
  onSearch(next: LogsSearch): void;
}

/**
 * The list in its four states (plan 18, B-17, S-61): a skeleton that keeps the grid; the error,
 * translated, with "try again" and its own trace; an empty view that **teaches** — widen the period,
 * take a filter out, raise the level —, or the buffer switched off in this installation; and the
 * lines, with the older and newer ones a press away.
 */
export function LogsBody({ view, search, clock, onSearch }: LogsBodyProps): React.JSX.Element {
  const { t } = useTranslation();
  const logs = view.query.view;

  if (logs.status === 'loading') {
    return (
      <LoadStatus
        isLoading
        loadingLabel={t('diagnostics.logs.loading')}
        error={null}
        onRetry={view.query.reload}
        rows={12}
      />
    );
  }

  if (logs.status === 'failed' && logs.error !== null) {
    return (
      <div className="flex flex-col gap-2">
        <ErrorState error={logs.error} onRetry={view.query.reload} />
        <LearnMore section="states" topic={t('diagnostics.logs.title')} />
      </div>
    );
  }

  if (logs.disabled) {
    return (
      <EmptyState
        title={t('diagnostics.logs.disabledTitle')}
        description={t('diagnostics.logs.disabledBody')}
        action={
          <LearnMore section={LOGS_HELP.buffer} topic={t('diagnostics.logs.disabledTitle')} />
        }
      />
    );
  }

  if (logs.rows.length === 0) {
    return <EmptyView view={view} search={search} onSearch={onSearch} />;
  }

  return <Lines view={view} clock={clock} />;
}

function EmptyView({ view, search, onSearch }: Omit<LogsBodyProps, 'clock'>): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <EmptyState
      title={t('diagnostics.logs.emptyTitle')}
      description={t('diagnostics.logs.emptyBody')}
      action={
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {hasFilters(search) && (
            <Button
              variant="outline"
              onClick={() => {
                onSearch({});
              }}
            >
              {t('diagnostics.logs.clearFilters')}
            </Button>
          )}
          <Button
            variant="outline"
            onClick={() => {
              view.setLevelsOpen(true);
            }}
          >
            {t('diagnostics.logs.raiseLevel')}
          </Button>
          <LearnMore section={LOGS_HELP.levels} topic={t('diagnostics.logs.emptyTitle')} />
        </div>
      }
    />
  );
}

function Lines({ view, clock }: Pick<LogsBodyProps, 'view' | 'clock'>): React.JSX.Element {
  const { t } = useTranslation();
  const { query } = view;
  const logs = query.view;

  return (
    <div className="flex flex-col gap-2">
      {logs.prevCursor !== null && (
        <Button
          variant="outline"
          className="self-start"
          disabled={query.isLoadingOlder}
          onClick={query.loadOlder}
        >
          {t('diagnostics.logs.older')}
        </Button>
      )}
      <LogList
        rows={logs.rows}
        expanded={view.expanded}
        wrap={view.wrap}
        clock={clock}
        received={logs.received}
        focus={view.focus}
        label={t('diagnostics.logs.listLabel')}
        actionsFor={view.actionsFor}
        onToggle={view.toggleLine}
        onTrace={view.openTrace}
      />
      {!view.following && (
        <Button
          variant="outline"
          className="self-start"
          disabled={query.isLoadingNewer}
          onClick={query.loadNewer}
        >
          {t('diagnostics.logs.newer')}
        </Button>
      )}
      {query.moreError !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(query.moreError.messageKey, query.moreError.params)}
        </p>
      )}
    </div>
  );
}
