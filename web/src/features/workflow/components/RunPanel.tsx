import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunStep } from '@remote-claude/contracts';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs';
import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useRunControls, useRunText, useWorkflowRun } from '../hooks/useWorkflowRuns';
import type { RunControls } from '../hooks/useWorkflowRuns';
import {
  CONTROL_KEYS,
  keyOf,
  REMEDIATION_KEYS,
  RUN_STATUS_KEYS,
  STEP_STATUS_KEYS,
} from '../lib/labels';
import { controlsOf, durationText, inCourse } from '../lib/run-state';
import type { RunExportFormat } from '../types/workflow';
import { ImportedRunBadge } from './ImportedRunBadge';
import { RetentionNotice } from './RetentionNotice';
import { RunExportDialog } from './RunExportDialog';
import type { RunControl } from '../types/workflow';
import { ErrorLine } from './ErrorLine';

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

type Tab = 'timeline' | 'decisions' | 'errors' | 'cost' | 'text';

/**
 * One run (plan 32, B-38; proposal §11.1, without the Flow tab of plan 36 nor the batches of plan 34):
 * the head live — state, duration, cost against the budget, decisions waiting (S-199) —, the controls
 * of its state with abort confirmed (S-203), and the tabs: the timeline, the decisions, the errors
 * with their remediations, the cost, and the run@1 text.
 */
export function RunPanel({
  runId,
  onWatchSession,
  onOpenConversation,
}: RunPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const run = useWorkflowRun(runId);
  const controls = useRunControls(runId);
  const [tab, setTab] = useState<Tab>('timeline');
  const [exporting, setExporting] = useState<RunExportFormat | null>(null);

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
  const data = run.data;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ImportedRunBadge
          origin={data.origin}
          status={data.status}
          imported={data.imported ?? null}
        />
        <Button variant="outline" onClick={() => setExporting('bundle')}>
          {t('workflow.runExchange.openExport')}
        </Button>
      </div>
      <RetentionNotice
        retention={data.retention ?? null}
        onExportBundle={() => setExporting('bundle')}
      />
      <RunHead run={data} />
      {data.origin === 'native' && (
        <Controls run={data} controls={controls} onWatchSession={onWatchSession} />
      )}
      <ErrorLine error={controls.control.error ?? controls.remedy.error ?? controls.guide.error} />
      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList>
          <TabsTrigger value="timeline">{t('workflow.panel.timeline')}</TabsTrigger>
          <TabsTrigger value="decisions">{t('workflow.panel.decisions')}</TabsTrigger>
          <TabsTrigger value="errors">{t('workflow.panel.errors')}</TabsTrigger>
          <TabsTrigger value="cost">{t('workflow.panel.cost')}</TabsTrigger>
          <TabsTrigger value="text">{t('workflow.panel.text')}</TabsTrigger>
        </TabsList>
        <TabsContent value="timeline">
          <Timeline
            steps={data.steps}
            {...(onOpenConversation === undefined ? {} : { onOpenConversation })}
          />
        </TabsContent>
        <TabsContent value="decisions">
          <Decisions run={data} />
        </TabsContent>
        <TabsContent value="errors">
          <Errors run={data} controls={controls} />
        </TabsContent>
        <TabsContent value="cost">
          <Cost run={data} />
        </TabsContent>
        <TabsContent value="text">
          <RunText runId={runId} shown={tab === 'text'} />
        </TabsContent>
      </Tabs>
      {exporting !== null && (
        <RunExportDialog
          runId={runId}
          inCourse={inCourse(data.status)}
          initial={exporting}
          onClose={() => setExporting(null)}
        />
      )}
    </div>
  );
}

/** The head of the run, as it is now (S-199). */
function RunHead({ run }: { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  const waiting = run.decisions.filter((decision) => decision.status === 'open').length;
  return (
    <dl className="grid grid-cols-2 gap-x-4 text-ui-sm md:grid-cols-4">
      <dt>{t('workflow.panel.status')}</dt>
      <dd data-status={run.status}>
        {t(keyOf(RUN_STATUS_KEYS, run.status, 'workflow.runStatus.unknown'))}
      </dd>
      <dt>{t('workflow.panel.duration')}</dt>
      <dd>{durationText(run.durationMs)}</dd>
      <dt>{t('workflow.panel.spent')}</dt>
      <dd>
        {run.cost.budget === null
          ? t('workflow.panel.spentOnly', { amount: run.cost.amount, unit: run.cost.unit })
          : t('workflow.panel.spentOf', {
              amount: run.cost.amount,
              budget: run.cost.budget,
              unit: run.cost.unit,
            })}
      </dd>
      <dt>{t('workflow.panel.waiting')}</dt>
      <dd>{t('workflow.panel.waitingCount', { count: waiting })}</dd>
    </dl>
  );
}

/** The session of the step in course, with its folder, when there is one — what "Watch" opens. */
function currentSession(run: WorkflowRun): { readonly id: string; readonly folder: string } | null {
  const seq = run.position?.seq ?? null;
  const session = (run.steps.find((entry) => entry.seq === seq) ?? run.steps.at(-1))?.session;
  const folder = session?.workspace ?? null;
  return session === undefined || session === null || folder === null
    ? null
    : { id: session.id, folder };
}

interface ControlsProps {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
  onWatchSession(session: { readonly id: string; readonly folder: string }): void;
}

/** The controls of the state of the run, abort asked first; guidance and "Watch" while a session works. */
function Controls({ run, controls, onWatchSession }: ControlsProps): React.JSX.Element {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const [guidance, setGuidance] = useState('');
  const session = currentSession(run);
  const apply = (control: RunControl): void => {
    if (control === 'abort') {
      setConfirming(true);
    } else {
      controls.control.mutate(control);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {controlsOf(run).map((control) => (
        <Button
          key={control}
          variant={control === 'abort' ? 'destructive' : 'outline'}
          disabled={controls.control.isPending}
          onClick={() => apply(control)}
        >
          {t(keyOf(CONTROL_KEYS, control, 'workflow.control.unknown'))}
        </Button>
      ))}
      {session !== null && (
        <Button variant="outline" onClick={() => onWatchSession(session)}>
          {t('workflow.panel.watch')}
        </Button>
      )}
      {session !== null && (run.status === 'running' || run.status === 'waiting') && (
        <form
          className="flex gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            controls.guide.mutate(guidance, { onSuccess: () => setGuidance('') });
          }}
        >
          <label className="sr-only" htmlFor="workflow-guidance">
            {t('workflow.panel.guidance')}
          </label>
          <input
            id="workflow-guidance"
            className="rounded border border-border p-1 text-ui-sm"
            placeholder={t('workflow.panel.guidance')}
            value={guidance}
            onChange={(event) => setGuidance(event.target.value)}
          />
          <Button variant="outline" type="submit" disabled={guidance.trim() === ''}>
            {t('workflow.panel.guide')}
          </Button>
        </form>
      )}
      {confirming && (
        <DialogFrame
          open
          onClose={() => setConfirming(false)}
          title={t('workflow.abort.title')}
          description={t('workflow.abort.description')}
          footer={
            <>
              <Button variant="outline" onClick={() => setConfirming(false)}>
                {t('workflow.abort.cancel')}
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  controls.control.mutate('abort', { onSettled: () => setConfirming(false) });
                }}
              >
                {t('workflow.abort.confirm')}
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}

/**
 * The conversation of a session of an imported run: opened read-only when this installation has it,
 * otherwise said to live only where the run came from (plan 33, B-17, S-125). Nothing for a session
 * of a run that ran here — "Watch" is its way in.
 */
function Conversation({
  session,
  onOpen,
}: {
  readonly session: NonNullable<WorkflowRunStep['session']>;
  onOpen?(conversation: { readonly folder: string; readonly id: string }): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (session.available === undefined) {
    return null;
  }
  const folder = session.workspace ?? null;
  const conversation = session.conversation;
  if (session.available && folder !== null && conversation !== null && onOpen !== undefined) {
    return (
      <Button variant="outline" onClick={() => onOpen({ folder, id: conversation.id })}>
        {t('workflow.runImported.openConversation')}
      </Button>
    );
  }
  return <p className="text-ui-sm">{t('workflow.runImported.conversationElsewhere')}</p>;
}

/** Each step in order, opened for its prompt, its output and its error (S-200). */
function Timeline({
  steps,
  onOpenConversation,
}: {
  readonly steps: readonly WorkflowRunStep[];
  onOpenConversation?(conversation: { readonly folder: string; readonly id: string }): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (steps.length === 0) {
    return <p className="text-ui-sm">{t('workflow.panel.noSteps')}</p>;
  }
  return (
    <ol className="flex flex-col gap-2 text-ui-sm">
      {steps.map((step) => (
        <li key={step.seq}>
          <details>
            <summary>
              {t('workflow.panel.step', {
                seq: step.seq,
                step: step.step,
                status: t(keyOf(STEP_STATUS_KEYS, step.status, 'workflow.stepStatus.unknown')),
              })}
            </summary>
            {step.prompt !== null && (
              <section aria-label={t('workflow.panel.prompt')}>
                <h4>{t('workflow.panel.prompt')}</h4>
                <pre className="whitespace-pre-wrap">{step.prompt}</pre>
              </section>
            )}
            {step.output !== null && (
              <section aria-label={t('workflow.panel.output')}>
                <h4>{t('workflow.panel.output')}</h4>
                <pre className="whitespace-pre-wrap">{JSON.stringify(step.output, null, 2)}</pre>
              </section>
            )}
            {step.error !== null && (
              <p role="note">{t(step.error.messageKey, step.error.params)}</p>
            )}
            {step.session !== null && (
              <Conversation
                session={step.session}
                {...(onOpenConversation === undefined ? {} : { onOpen: onOpenConversation })}
              />
            )}
          </details>
        </li>
      ))}
    </ol>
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
      {run.decisions.map((decision) => (
        <li key={decision.id}>
          {decision.status === 'answered'
            ? t('workflow.panel.decisionAnswered', {
                title: decision.title,
                from: t(
                  decision.from === 'mobile'
                    ? 'workflow.panel.fromMobile'
                    : 'workflow.panel.fromWeb',
                ),
              })
            : run.origin === 'imported' && decision.status === 'open'
              ? t('workflow.runImported.openAtOrigin', { title: decision.title })
              : t('workflow.panel.decisionWaiting', { title: decision.title })}
        </li>
      ))}
    </ul>
  );
}

/** The errors of the run, each with what it offers as buttons, held while one is applied (S-201, S-204). */
function Errors({
  run,
  controls,
}: {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
}): React.JSX.Element {
  const { t } = useTranslation();
  const failed = run.steps.flatMap((step) =>
    step.error === null ? [] : [{ ...step, error: step.error }],
  );
  if (failed.length === 0) {
    return <p className="text-ui-sm">{t('workflow.panel.noErrors')}</p>;
  }
  return (
    <ul className="flex flex-col gap-2 text-ui-sm">
      {failed.map((step) => {
        const error = step.error;
        const applied = run.remediations.findLast((entry) => entry.errorSeq === step.seq) ?? null;
        return (
          <li key={step.seq} className="rounded border border-border p-2">
            <p className="font-medium">{t(error.messageKey, error.params)}</p>
            {error.details !== null && <pre className="whitespace-pre-wrap">{error.details}</pre>}
            {applied !== null && (
              <p role="status">
                {t(
                  applied.from === 'mobile'
                    ? 'workflow.panel.appliedMobile'
                    : 'workflow.panel.appliedWeb',
                  {
                    action: t(
                      keyOf(REMEDIATION_KEYS, applied.action, 'workflow.remediation.unknown'),
                    ),
                  },
                )}
              </p>
            )}
            {error.open && run.origin === 'native' && (
              <div className="flex flex-wrap gap-1">
                {error.remediations.map((action) => (
                  <Button
                    key={action}
                    variant="outline"
                    disabled={controls.remedy.isPending}
                    onClick={() => controls.remedy.mutate({ error: step.seq, action })}
                  >
                    {t(keyOf(REMEDIATION_KEYS, action, 'workflow.remediation.unknown'))}
                  </Button>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** What each step cost, and the run against its budget. */
function Cost({ run }: { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-1 text-ui-sm">
      {run.steps
        .filter((step) => step.cost !== null)
        .map((step) => (
          <li key={step.seq}>
            {t('workflow.panel.stepCost', {
              step: step.step,
              amount: step.cost,
              unit: run.cost.unit,
            })}
          </li>
        ))}
      <li className="font-medium">
        {t('workflow.panel.spentOnly', { amount: run.cost.amount, unit: run.cost.unit })}
      </li>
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
