import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunStep } from '@remote-claude/contracts';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Button } from '@/shared/components/ui/button';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useClock } from '@/shared/hooks/useClock';
import { useRunControls, useRunText, useWorkflowRun } from '../hooks/useWorkflowRuns';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { batchesOf, errorsOf, hasEnded } from '../lib/batches';
import { decisionTitle } from '../lib/run-text';
import { inCourse } from '../lib/run-state';
import type { RunExportFormat } from '../types/workflow';
import { BatchList } from './BatchList';
import { ImportedRunBadge } from './ImportedRunBadge';
import { RetentionNotice } from './RetentionNotice';
import { RunBatchTabs } from './RunBatchTabs';
import { RunGantt } from './RunGantt';
import { RunControlsBar } from './RunControlsBar';
import { ResumeAfterEdit } from './ResumeAfterEdit';
import { RunFlow } from './RunFlow';
import type { FlowSpot } from './RunFlow';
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
  /** Where the panel opens — a tab, and on the flow a node and a batch (plan 36, S-126). */
  readonly place?: RunPlace;
  /** The tab, the node or the batch changed: what the address keeps. */
  onPlace?(place: RunPlace): void;
  /**
   * `editAndResume` (plan 36, B-25): the editor of the workflow on the version that ran, to come back
   * to the run with a newer one. Without it, the dialog of plan 34 guides by export and import.
   */
  onEditAndResume?(request: EditAndResume): void;
  /** "Fix with the assistant" of a run that failed (plan 41, B-14) — absent where there is none. */
  onAskAssistant?(request: AskAssistant): void;
}

/** What "fix with the assistant" carries to the editor (plan 41, D-11, D-17). */
export interface AskAssistant {
  readonly runId: string;
  readonly workflowId: string;
  /** The version that ran. */
  readonly version: number;
  /** The way back to resume it, when its error takes a newer version — `null` when it only fixes. */
  readonly resume: EditAndResume | null;
}

/** Where a run's panel stands, as its address says it. */
export interface RunPlace {
  readonly tab?: string;
  readonly node?: string;
  readonly item?: number;
  /** Back from the editor with a newer version: the error to resume, in that version (S-127). */
  readonly resume?: { readonly error: number; readonly version: number };
}

/** What "edit and resume" carries to the editor, and back (plan 36, B-25). */
export interface EditAndResume {
  readonly runId: string;
  readonly workflowId: string;
  readonly version: number;
  readonly error: number;
  readonly step: string;
  readonly item: number | null;
}

type Tab =
  | 'flow'
  | 'batches'
  | 'timeline'
  | 'gantt'
  | 'notes'
  | 'decisions'
  | 'errors'
  | 'commits'
  | 'cost'
  | 'text';

/**
 * One run (plan 32, B-38; plan 34, B-31, B-32; plan 36, B-23; proposal §11.1): the head live —
 * state, batches done, duration, cost against the budget, decisions waiting —, the controls of its
 * state, the flow of the version that ran, a row per batch, the tabs — notes, errors with their
 * remediations, commits, cost — and, once it ended, the report.
 */
export function RunPanel({ runId, ...rest }: RunPanelProps): React.JSX.Element {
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
  return <LoadedRun run={run.data} {...rest} />;
}

/** The tabs of the panel, in order, and whether only a run with batches has them. */
const TABS: readonly (readonly [Tab, string, boolean])[] = [
  ['flow', 'workflow.panel.flow', false],
  ['batches', 'workflow.panel.batches', true],
  ['timeline', 'workflow.panel.timeline', false],
  // Plan 42, B-22: each step and batch on the axis of time.
  ['gantt', 'workflow.panel.gantt', false],
  ['notes', 'workflow.panel.notes', true],
  ['decisions', 'workflow.panel.decisions', false],
  ['errors', 'workflow.panel.errors', false],
  ['commits', 'workflow.panel.commits', true],
  ['cost', 'workflow.panel.cost', false],
  ['text', 'workflow.panel.text', false],
];

/** A tab the address names, when it is one. */
function tabOf(value: string | undefined): Tab | null {
  return TABS.find(([tab]) => tab === value)?.[0] ?? null;
}

/** A spot of the flow, as the address keeps it. */
function placeOf(spot: FlowSpot): RunPlace {
  return {
    tab: 'flow',
    ...(spot.node === null ? {} : { node: spot.node }),
    ...(spot.item === null ? {} : { item: spot.item }),
  };
}

/** "Edit and resume" of a step of [run] — none for an imported run, or one of a loose version. */
function editAndResumeOf(
  run: WorkflowRun,
  onEditAndResume: RunPanelProps['onEditAndResume'],
): ((step: WorkflowRunStep) => void) | undefined {
  const workflowId = run.workflow.id;
  if (onEditAndResume === undefined || workflowId === null || run.origin !== 'native') {
    return undefined;
  }
  return (step) => {
    onEditAndResume(resumeOf(run, workflowId, step));
  };
}

/** The states a run with an error may be asked about: it failed, or it stopped with one (D-05). */
const STOPPED: readonly string[] = ['failed', 'stopped', 'interrupted'];

/**
 * What the assistant is asked of [run] — `null` when it did not fail, ran elsewhere or has no workflow
 * here (plan 41, S-80, S-102). The error it may resume from is the last one open that takes it (D-17).
 */
export function askAssistantOf(run: WorkflowRun): AskAssistant | null {
  const errors = errorsOf(run.steps);
  const workflowId = run.workflow.id;
  const failed = run.status === 'failed' || (STOPPED.includes(run.status) && errors.length > 0);
  if (!failed || workflowId === null || run.origin !== 'native') {
    return null;
  }
  const { version } = run.workflow;
  const resumable = errors.findLast(
    ({ error }) => error.open && error.remediations.includes('editAndResume'),
  );
  return {
    runId: run.id,
    workflowId,
    version,
    resume: resumable === undefined ? null : resumeOf(run, workflowId, resumable.step),
  };
}

/** "Edit and resume" of [step] — the version that ran, and the way back to it. */
function resumeOf(run: WorkflowRun, workflowId: string, step: WorkflowRunStep): EditAndResume {
  return {
    runId: run.id,
    workflowId,
    version: run.workflow.version,
    error: step.seq,
    step: step.step,
    item: step.item?.index ?? null,
  };
}

/** What the tabs pass on, when the screen gives it: the conversation opener, the editor. */
function extrasOf(
  run: WorkflowRun,
  onOpenConversation: RunPanelProps['onOpenConversation'],
  onEditAndResume: RunPanelProps['onEditAndResume'],
) {
  const editAndResume = editAndResumeOf(run, onEditAndResume);
  return {
    opener: onOpenConversation === undefined ? {} : { onOpenConversation },
    editor: editAndResume === undefined ? {} : { onEditAndResume: editAndResume },
  };
}

/** Back from the editor with a version saved for a run of here: where to resume (S-127). */
function BackFromEditor({
  run,
  controls,
  place,
  onDone,
}: {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
  readonly place: RunPlace | undefined;
  onDone(): void;
}): React.JSX.Element | null {
  const resume = place?.resume;
  if (resume === undefined || run.origin !== 'native') {
    return null;
  }
  return <ResumeAfterEdit run={run} controls={controls} resume={resume} onDone={onDone} />;
}

/** The refusal of the last thing asked of the run, whichever it was. */
function refusalOf(controls: RunControls) {
  return (
    controls.control.error ?? controls.remedy.error ?? controls.guide.error ?? controls.item.error
  );
}

/** The tab shown, the spot of the flow, and how both reach the address. */
function usePlace(place: RunPlace | undefined, onPlace: RunPanelProps['onPlace']) {
  const [chosen, setChosen] = useState<Tab | null>(tabOf(place?.tab));
  const [spot, setSpot] = useState<FlowSpot>({
    node: place?.node ?? null,
    item: place?.item ?? null,
  });
  return {
    chosen,
    spot,
    setTab: (tab: Tab): void => {
      setChosen(tab);
      onPlace?.(tab === 'flow' ? placeOf(spot) : { tab });
    },
    moveSpot: (next: FlowSpot): void => {
      setChosen('flow');
      setSpot(next);
      onPlace?.(placeOf(next));
    },
  };
}

/** The panel of a run read. */
function LoadedRun({
  run,
  onWatchSession,
  onOpenConversation,
  place,
  onPlace,
  onEditAndResume,
  onAskAssistant,
}: Omit<RunPanelProps, 'runId'> & { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  const controls = useRunControls(run.id);
  const { chosen, spot, setTab, moveSpot } = usePlace(place, onPlace);
  const now = useClock(inCourse(run.status));
  const batches = batchesOf(run);
  const chained = (run.items ?? []).length > 0;
  const tab = chosen ?? (chained ? 'batches' : 'timeline');
  const { opener, editor } = extrasOf(run, onOpenConversation, onEditAndResume);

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
      {onAskAssistant !== undefined && <AskAssistantButton run={run} onAsk={onAskAssistant} />}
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
        <TabsContent value="flow">
          <RunFlow
            run={run}
            controls={controls}
            spot={spot}
            onSpot={moveSpot}
            {...editor}
            {...opener}
          />
        </TabsContent>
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
          <RunTimeline run={run} controls={controls} {...opener} />
        </TabsContent>
        <TabsContent value="gantt">
          <RunGantt run={run} />
        </TabsContent>
        <TabsContent value="decisions">
          <Decisions run={run} />
        </TabsContent>
        <TabsContent value="errors">
          <RunErrors
            run={run}
            controls={controls}
            onResumeFrom={() => setTab('timeline')}
            onSeeInFlow={(step) => moveSpot({ node: step.step, item: step.item?.index ?? null })}
            {...editor}
          />
        </TabsContent>
        <RunBatchTabs run={run} batches={batches} />
        <TabsContent value="text">
          <RunText runId={run.id} shown={tab === 'text'} />
        </TabsContent>
      </Tabs>
      <BackFromEditor
        run={run}
        controls={controls}
        place={place}
        onDone={() => {
          // The way back from the editor is used once: the address keeps the place, not it.
          onPlace?.(tab === 'flow' ? placeOf(spot) : { tab });
        }}
      />
    </div>
  );
}

/** "Fix with the assistant" (plan 41, B-14; D-11): only on a run of here that failed. */
function AskAssistantButton({
  run,
  onAsk,
}: {
  readonly run: WorkflowRun;
  onAsk(request: AskAssistant): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const request = askAssistantOf(run);
  if (request === null) {
    return null;
  }
  return (
    <Button
      variant="outline"
      className="gap-1.5 self-start"
      onClick={() => {
        onAsk(request);
      }}
    >
      <Sparkles aria-hidden className="size-4" />
      {t('workflow.panel.askAssistant')}
    </Button>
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
