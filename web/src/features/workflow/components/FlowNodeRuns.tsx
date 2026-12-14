import { useTranslation } from 'react-i18next';
import type {
  WorkflowRun,
  WorkflowRunFlowPayload,
  WorkflowRunStep,
} from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { keyOf, STEP_STATUS_KEYS } from '../lib/labels';
import { durationText } from '../lib/run-state';
import { HandoffNote } from './BatchDetail';
import { ErrorEntry, useErrorRemedies } from './RunErrors';
import { StepBody } from './RunTimeline';

/** What the drawing of a run hands on, when the screen gives it: the editor, the conversations. */
export interface RunFlowHandlers {
  onEditAndResume?(step: WorkflowRunStep): void;
  onOpenConversation?(conversation: { readonly folder: string; readonly id: string }): void;
}

export interface FlowNodeRunsProps extends RunFlowHandlers {
  readonly run: WorkflowRun;
  readonly drawn: WorkflowRunFlowPayload;
  /** The node chosen on the drawing — `null` before one is. */
  readonly node: string | null;
  readonly controls: RunControls;
}

/** The executions of [node] in the batch drawn — every one outside a batch, too. */
function executionsOf(run: WorkflowRun, node: string, item: number | null): WorkflowRunStep[] {
  return run.steps.filter(
    (step) =>
      step.step === node && (item === null || step.item === null || step.item.index === item),
  );
}

/**
 * The node chosen on the drawing of a run (plan 36, B-24; S-121…S-123): its executions as the record
 * has them — when, how long, the cost, the prompt, the note, the verification and the error with its
 * diagnosis —; **only** the remediations the server offers for an error still open, each a button off
 * while one flies; "Resume from here" when the server offers `resumeFrom`, with the node and the batch
 * drawn. An imported run is drawn frozen: nothing to apply (S-130).
 */
export function FlowNodeRuns(props: FlowNodeRunsProps): React.JSX.Element {
  const { t } = useTranslation();
  const { run, drawn, node, controls } = props;
  const resumeHere = (): void => {
    const offered = drawn.errors.find((error) => error.remediations.includes('resumeFrom'));
    if (offered !== undefined && node !== null) {
      controls.remedy.mutate({
        error: offered.seq,
        action: 'resumeFrom',
        step: node,
        ...(drawn.item === null ? {} : { item: drawn.item }),
      });
    }
  };
  const remedies = useErrorRemedies(run, controls, resumeHere, props.onEditAndResume);
  if (node === null) {
    return <p className="text-ui-sm text-muted-foreground">{t('workflow.flow.choose')}</p>;
  }
  const executions = executionsOf(run, node, drawn.item);
  const resumable =
    !drawn.imported &&
    !node.startsWith('$') &&
    drawn.errors.some((error) => error.remediations.includes('resumeFrom'));
  return (
    <section
      aria-label={t('workflow.flow.node', { step: node })}
      className="flex flex-col gap-2 text-ui-sm"
    >
      <h3 className="font-ui-strong">{t('workflow.flow.node', { step: node })}</h3>
      {resumable && (
        <Button className="self-start" disabled={controls.remedy.isPending} onClick={resumeHere}>
          {t('workflow.flow.resumeHere')}
        </Button>
      )}
      {executions.length === 0 ? (
        <p>{t('workflow.flow.notRun')}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {executions.map((step, index) => (
            <li key={step.seq} className="rounded border p-2">
              <Execution
                run={run}
                step={step}
                open={index === executions.length - 1}
                controls={controls}
                remedies={remedies}
                {...(props.onOpenConversation === undefined
                  ? {}
                  : { onOpenConversation: props.onOpenConversation })}
              />
            </li>
          ))}
        </ol>
      )}
      {remedies.dialogs}
    </section>
  );
}

/** One execution of the node, opened when it is the last. */
function Execution({
  run,
  step,
  open,
  controls,
  remedies,
  onOpenConversation,
}: {
  readonly run: WorkflowRun;
  readonly step: WorkflowRunStep;
  readonly open: boolean;
  readonly controls: RunControls;
  readonly remedies: ReturnType<typeof useErrorRemedies>;
  onOpenConversation?(conversation: { readonly folder: string; readonly id: string }): void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  return (
    <details open={open}>
      <summary>
        {t('workflow.flow.execution', {
          seq: step.seq,
          status: t(keyOf(STEP_STATUS_KEYS, step.status, 'workflow.stepStatus.unknown')),
          at:
            step.startedAt === null
              ? t('workflow.flow.notStarted')
              : new Date(step.startedAt).toLocaleString(i18n.language),
          duration: durationText(step.durationMs),
        })}
      </summary>
      <div className="flex flex-col gap-1 pt-1">
        {step.cost !== null && <p>{t('workflow.flow.cost', { cost: step.cost })}</p>}
        <StepBody
          step={step}
          {...(onOpenConversation === undefined ? {} : { onOpenConversation })}
        />
        {step.handoff !== undefined && step.handoff !== null && (
          <HandoffNote handoff={step.handoff} />
        )}
        {step.verification !== undefined && step.verification !== null && (
          <section aria-label={t('workflow.batches.verification')}>
            <h4 className="font-medium">{t('workflow.batches.verification')}</h4>
            <pre className="whitespace-pre-wrap text-ui-xs">{step.verification.summary}</pre>
          </section>
        )}
        {step.error !== null && (
          <ErrorEntry
            run={run}
            step={step}
            error={step.error}
            controls={controls}
            remedies={remedies}
          />
        )}
      </div>
    </details>
  );
}
