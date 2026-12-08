import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { FilterSelect } from '@/shared/components/FilterSelect';
import { EmptyState } from '@/shared/components/EmptyState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useWorkflowRuns } from '../hooks/useWorkflowRuns';
import { useWorkflows } from '../hooks/useWorkflows';
import { keyOf, RUN_STATUS_KEYS } from '../lib/labels';
import { durationText } from '../lib/run-state';
import { useRunsExport } from '../hooks/useRunExchange';
import type { FileExport } from '@/shared/hooks/useFileExport';
import { ErrorLine } from './ErrorLine';
import { ImportedRunBadge } from './ImportedRunBadge';
import { RunImportDialog } from './RunImportDialog';

export interface RunsScreenProps {
  onOpenRun(runId: string): void;
}

/** How far back the list looks. */
const PERIODS = { day: 86_400_000, week: 7 * 86_400_000, all: Number.POSITIVE_INFINITY } as const;
type Period = keyof typeof PERIODS;

/**
 * The runs of the user (plan 32, B-37): by workflow, state and period, the active ones on top, and a
 * new one appearing as it starts, without reading again (S-197, S-198).
 */
export function RunsScreen({ onOpenRun }: RunsScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const [workflowId, setWorkflowId] = useState('');
  const [status, setStatus] = useState('');
  const [origin, setOrigin] = useState<'' | 'native' | 'imported'>('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const many = useRunsExport();
  const [period, setPeriod] = useState<Period>('all');
  // When the person chose the period — the list counts back from then, not from every render.
  const [chosenAt, setChosenAt] = useState(() => Date.now());
  const workflows = useWorkflows();
  const page = useWorkflowRuns({
    workflowId: workflowId === '' ? undefined : workflowId,
    status: status === '' ? undefined : status,
    origin: origin === '' ? undefined : origin,
  });
  const since = chosenAt - PERIODS[period];
  const runs = page.runs.filter(
    (run) => run.startedAt === null || Date.parse(run.startedAt) >= since,
  );

  return (
    <div className="flex flex-col gap-4">
      <RunFilters
        filters={[
          {
            label: t('workflow.runs.workflow'),
            value: workflowId,
            options: [
              { value: '', label: t('workflow.runs.anyWorkflow') },
              ...(workflows.list?.items ?? []).map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ],
            onChange: setWorkflowId,
          },
          {
            label: t('workflow.runs.status'),
            value: status,
            options: [
              { value: '', label: t('workflow.runs.anyStatus') },
              ...Object.entries(RUN_STATUS_KEYS).map(([value, key]) => ({ value, label: t(key) })),
            ],
            onChange: setStatus,
          },
          {
            label: t('workflow.runOrigin.label'),
            value: origin,
            options: [
              { value: '', label: t('workflow.runOrigin.any') },
              { value: 'native', label: t('workflow.runOrigin.native') },
              { value: 'imported', label: t('workflow.runOrigin.imported') },
            ],
            onChange: (value) => setOrigin(value as '' | 'native' | 'imported'),
          },
          {
            label: t('workflow.runs.period'),
            value: period,
            options: [
              { value: 'day', label: t('workflow.runs.day') },
              { value: 'week', label: t('workflow.runs.week') },
              { value: 'all', label: t('workflow.runs.all') },
            ],
            onChange: (value) => {
              setPeriod(value as Period);
              setChosenAt(Date.now());
            },
          },
        ]}
      />
      <ExchangeBar
        selected={selected}
        many={many}
        onExport={() => many.run([...selected])}
        onImport={() => setImporting(true)}
      />
      {importing && (
        <RunImportDialog
          onClose={() => setImporting(false)}
          onOpenRun={(runId) => {
            setImporting(false);
            onOpenRun(runId);
          }}
        />
      )}
      {page.error !== null || page.isLoading ? (
        <LoadStatus
          isLoading={page.isLoading}
          error={page.error}
          loadingLabel={t('workflow.runs.loading')}
          onRetry={page.retry}
          rows={3}
        />
      ) : runs.length === 0 ? (
        <EmptyState title={t('workflow.runs.empty')} description={t('workflow.runs.emptyHelp')} />
      ) : (
        <ul aria-label={t('workflow.runs.caption')} className="flex flex-col gap-1 text-ui-sm">
          {runs.map((run) => (
            <li key={run.id} className="flex flex-wrap items-center gap-3">
              <input
                type="checkbox"
                aria-label={t('workflow.runExchange.select', { name: run.workflowName })}
                checked={selected.has(run.id)}
                onChange={() => setSelected((was) => toggled(was, run.id))}
              />
              <Button variant="outline" onClick={() => onOpenRun(run.id)}>
                {run.workflowName}
              </Button>
              <span data-status={run.status}>
                {t(keyOf(RUN_STATUS_KEYS, run.status, 'workflow.runStatus.unknown'))}
              </span>
              <span>
                {run.startedAt === null
                  ? t('workflow.runs.notStarted')
                  : new Intl.DateTimeFormat(i18n.language, {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }).format(new Date(run.startedAt))}
              </span>
              <span>{durationText(run.durationMs)}</span>
              <span>
                {t('workflow.runs.cost', { amount: run.cost.amount, unit: run.cost.unit })}
              </span>
              <ImportedRunBadge origin={run.origin} status={run.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** [set] with [id] added, or taken away when it was there. */
function toggled(set: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(set);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
}

interface ExchangeBarProps {
  readonly selected: ReadonlySet<string>;
  readonly many: FileExport<[runIds: readonly string[]]>;
  onExport(): void;
  onImport(): void;
}

/**
 * Importing, and exporting the runs selected (plan 33, B-20, B-21): "Export selected" shows only
 * with a selection, with its count (S-115, S-116); above the ceiling the answer says the count and
 * the ceiling, and suggests selecting fewer — the button off until the selection changes.
 */
function ExchangeBar({ selected, many, onExport, onImport }: ExchangeBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const [refusedFor, setRefusedFor] = useState<ReadonlySet<string> | null>(null);
  const tooMany = many.error?.code === 'WORKFLOW_RUN_EXPORT_TOO_LARGE';
  const blocked = tooMany && refusedFor === selected;
  return (
    <div className="flex flex-wrap items-center gap-2 text-ui-sm">
      <Button variant="outline" onClick={onImport}>
        {t('workflow.runImport.open')}
      </Button>
      {selected.size > 0 && (
        <Button
          variant="outline"
          disabled={many.exporting || blocked}
          onClick={() => {
            setRefusedFor(selected);
            onExport();
          }}
        >
          {t('workflow.runExchange.exportSelected', { count: selected.size })}
        </Button>
      )}
      {many.saved !== null && (
        <span role="status">{t('workflow.runExchange.saved', { file: many.saved })}</span>
      )}
      {tooMany && many.error !== null ? (
        <p role="alert">{t('workflow.runExchange.tooMany', many.error.params)}</p>
      ) : (
        <ErrorLine error={many.error} />
      )}
    </div>
  );
}

interface RunFilter {
  /** Translated. */
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  onChange(value: string): void;
}

/** The filters of the list, side by side — each a select of its own. */
function RunFilters({ filters }: { readonly filters: readonly RunFilter[] }): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-3">
      {filters.map((filter) => (
        <FilterSelect key={filter.label} {...filter} />
      ))}
    </div>
  );
}
