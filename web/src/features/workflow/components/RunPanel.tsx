import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun } from '@remote-claude/contracts';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Button } from '@/shared/components/ui/button';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useClock } from '@/shared/hooks/useClock';
import { useRunControls, useRunText, useWorkflowRun } from '../hooks/useWorkflowRuns';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { batchesOf, hasEnded } from '../lib/batches';
import { decisionTitle } from '../lib/run-text';
import { inCourse } from '../lib/run-state';
import type { RunExportFormat } from '../types/workflow';
import { BatchList } from './BatchList';
import { ImportedRunBadge } from './ImportedRunBadge';
import { RetentionNotice } from './RetentionNotice';
import { RunBatchTabs } from './RunBatchTabs';
import { RunControlsBar } from './RunControlsBar';
import { RunErrors } from './RunErrors';
import { RunExportDialog } from './RunExportDialog';
import { RunHead } from './RunHead';
import { RunRefusal } from './RunRefusal';
import { RunReport } from './RunReport';
import { RunTimeline } from './RunTimeline';

export interface RunPanelProps {
  readonly runId: string;
  /** Opens a session of the run in the panel of the agent of its folder (S-205). */
  onWatchSession(session: { readonly id: string; readonly folder: string }): void;
  /**
   * Opens, read-only, the conversation of a session of an imported run that this installation has
   * (plan 33, B-17, S-125).
   */
  onOpenConversation?(conversation: { readonly folder: string; readonly id: string }): void;
}

type Tab = 'batches' | 'timeline' | 'notes' | 'decisions' | 'errors' | 'commits' | 'cost' | 'text';

/**
 * One run (plan 32, B-38; plan 34, B-31, B-32; proposal §11.1, without the Flow tab of plan 36): the
 * head live — state, batches done, duration, cost against the budget, decisions waiting —, the
 * controls of its state, a row per batch, the tabs — notes, errors with their remediations, commits,
 * cost — and, once it ended, the report.
 */
export function RunPanel({
  runId,
  onWatchSession,
  onOpenConversation,
}: RunPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const run = useWorkflowRun(runId);

  if (run.data === undefined) {
    return (
      <LoadStatus
        isLoading={run.error === null}
        error={run.error}
        loadingLabel={t('workflow.panel.loading')}
        onRetry={() => {
          void run.refetch();
        }}
      />
    );
  }
  return (
    <LoadedRun
      run={run.data}
      onWatchSession={onWatchSession}
      {...(onOpenConversation === undefined ? {} : { onOpenConversation })}
    />
  );
}

/** The tabs of the panel, in order, and whether only a run with batches has them. */
const TABS: readonly (readonly [Tab, string, boolean])[] = [
  ['batches', 'workflow.panel.batches', true],
  ['timeline', 'workflow.panel.timeline', false],
  ['notes', 'workflow.panel.notes', true],
  ['decisions', 'workflow.panel.decisions', false],
  ['errors', 'workflow.panel.errors', false],
  ['commits', 'workflow.panel.commits', true],
  ['cost', 'workflow.panel.cost', false],
  ['text', 'workflow.panel.text', false],
];

/** The refusal of the last thing asked of the run, whichever it was. */
function refusalOf(controls: RunControls) {
  return (
    controls.control.error ?? controls.remedy.error ?? controls.guide.error ?? controls.item.error
  );
}

/** The panel of a run read. */
function LoadedRun({
  run,
  onWatchSession,
  onOpenConversation,
}: Omit<RunPanelProps, 'runId'> & { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  const controls = useRunControls(run.id);
  const [chosen, setTab] = useState<Tab | null>(null);
  const now = useClock(inCourse(run.status));
  const batches = batchesOf(run);
  const chained = (run.items ?? []).length > 0;
  const tab = chosen ?? (chained ? 'batches' : 'timeline');

  return (
    <div className="flex flex-col gap-3">
      <RunTop run={run} />
      <RunHead run={run} batches={batches} />
      {run.origin === 'native' && (
        <RunControlsBar
          run={run}
          batches={batches}
          controls={controls}
          onWatchSession={onWatchSession}
        />
      )}
      <RunRefusal error={refusalOf(controls)} now={now} />
      {chained && hasEnded(run.status) && <RunReport run={run} batches={batches} />}
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList className="flex-wrap">
          {TABS.filter(([, , only]) => chained || !only).map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {t(label)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="batches">
          <BatchList
            run={run}
            batches={batches}
            controls={controls}
            now={now}
            onWatchSession={onWatchSession}
          />
        </TabsContent>
        <TabsContent value="timeline">
          <RunTimeline
            run={run}
            controls={controls}
            {...(onOpenConversation === undefined ? {} : { onOpenConversation })}
          />
        </TabsContent>
        <TabsContent value="decisions">
          <Decisions run={run} />
        </TabsContent>
        <TabsContent value="errors">
          <RunErrors run={run} controls={controls} onResumeFrom={() => setTab('timeline')} />
        </TabsContent>
        <RunBatchTabs run={run} batches={batches} />
        <TabsContent value="text">
          <RunText runId={run.id} shown={tab === 'text'} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Where the run came from, when it leaves, and its export. */
function RunTop({ run }: { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState<RunExportFormat | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ImportedRunBadge origin={run.origin} status={run.status} imported={run.imported ?? null} />
        <Button variant="outline" onClick={() => setExporting('bundle')}>
          {t('workflow.runExchange.openExport')}
        </Button>
      </div>
      <RetentionNotice
        retention={run.retention ?? null}
        onExportBundle={() => setExporting('bundle')}
      />
      {exporting !== null && (
        <RunExportDialog
          runId={run.id}
          inCourse={inCourse(run.status)}
          initial={exporting}
          onClose={() => setExporting(null)}
        />
      )}
    </>
  );
}

/** The decisions the run opened — waiting, or answered, by whom and from where. */
function Decisions({ run }: { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  if (run.decisions.length === 0) {
    return <p className="text-ui-sm">{t('workflow.panel.noDecisions')}</p>;
  }
  return (
    <ul className="flex flex-col gap-1 text-ui-sm">
      {run.decisions.map((decision) => {
        const title = decisionTitle(t, decision);
        return (
          <li key={decision.id}>
            {decision.status === 'answered'
              ? t('workflow.panel.decisionAnswered', {
                  title,
                  from: t(
                    decision.from === 'mobile'
                      ? 'workflow.panel.fromMobile'
                      : 'workflow.panel.fromWeb',
                  ),
                })
              : run.origin === 'imported' && decision.status === 'open'
                ? t('workflow.runImported.openAtOrigin', { title })
                : t('workflow.panel.decisionWaiting', { title })}
          </li>
        );
      })}
    </ul>
  );
}

/** The run@1 text, read only when the tab is opened (S-202). */
function RunText({
  runId,
  shown,
}: {
  readonly runId: string;
  readonly shown: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const text = useRunText(runId, shown);
  if (text.data === undefined) {
    return (
      <LoadStatus
        isLoading={text.isLoading}
        error={text.error}
        loadingLabel={t('workflow.panel.textLoading')}
        onRetry={() => {
          void text.refetch();
        }}
      />
    );
  }
  return (
    <pre
      aria-label={t('workflow.panel.text')}
      className="max-h-[60vh] overflow-auto text-ui-sm"
      aria-readonly
    >
      {text.data}
    </pre>
  );
}
