import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunStep } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { batchesOf, batchName, errorsOf } from '../lib/batches';
import { keyOf, STEP_STATUS_KEYS } from '../lib/labels';
import { ErrorLine } from './ErrorLine';

export interface RunTimelineProps {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
  onOpenConversation?(conversation: { readonly folder: string; readonly id: string }): void;
}

/** The open error that offers `resumeFrom` — the one the picker answers (D-30). */
function resumable(run: WorkflowRun): WorkflowRunStep | null {
  if (run.origin !== 'native') {
    return null;
  }
  return (
    errorsOf(run.steps).find(({ error }) => error.open && error.remediations.includes('resumeFrom'))
      ?.step ?? null
  );
}

/** Each step in order, opened for its prompt, its output and its error (S-200) — and where to resume. */
export function RunTimeline({
  run,
  controls,
  onOpenConversation,
}: RunTimelineProps): React.JSX.Element {
  const { t } = useTranslation();
  const failed = resumable(run);
  if (run.steps.length === 0) {
    return <p className="text-ui-sm">{t('workflow.panel.noSteps')}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {failed !== null && <ResumeFrom run={run} failed={failed} controls={controls} />}
      <ol className="flex flex-col gap-2 text-ui-sm">
        {run.steps.map((step) => (
          <li key={step.seq}>
            <details>
              <summary>
                {t('workflow.panel.step', {
                  seq: step.seq,
                  step: step.item === null ? step.step : `${step.step} · ${step.item.value}`,
                  status: t(keyOf(STEP_STATUS_KEYS, step.status, 'workflow.stepStatus.unknown')),
                })}
              </summary>
              <StepBody
                step={step}
                {...(onOpenConversation === undefined ? {} : { onOpenConversation })}
              />
            </details>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** What a step asked, gave back and failed with — and its conversation, on an imported run. */
function StepBody({
  step,
  onOpenConversation,
}: {
  readonly step: WorkflowRunStep;
  onOpenConversation?(conversation: { readonly folder: string; readonly id: string }): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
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
      <AnswerSummary step={step} />
      {step.error !== null && <p role="note">{t(step.error.messageKey, step.error.params)}</p>}
      {step.session !== null && (
        <Conversation
          session={step.session}
          {...(onOpenConversation === undefined ? {} : { onOpen: onOpenConversation })}
        />
      )}
    </>
  );
}

/** Who answered a request for this step — `question.answer` and `plan.decide` (plan 35, B-22). */
const ANSWERED_BY: Readonly<Record<string, string>> = {
  fixed: 'workflow.answered.fixed',
  responder: 'workflow.answered.responder',
  person: 'workflow.answered.person',
};

/**
 * What an answer step came to (plan 35, B-22, S-108): who answered — the fixed answer, the responder,
 * or the person, first — and, when the request went back to the person, why.
 */
function AnswerSummary({ step }: { readonly step: WorkflowRunStep }): React.JSX.Element | null {
  const { t } = useTranslation();
  const by = step.output?.['answeredBy'];
  const key = typeof by === 'string' ? ANSWERED_BY[by] : undefined;
  if (key === undefined) {
    return null;
  }
  const back = step.output?.['handedOver'];
  return (
    <p role="status" className="text-ui-sm">
      {typeof back === 'string'
        ? t('workflow.answered.handedOver', { reason: t(`permission.handedOver.${back}`) })
        : t(key)}
    </p>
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

/**
 * Where to resume a failed run from (D-30, S-189): a step of the workflow, and a batch when the step
 * runs inside a loop — the step that failed and its batch to begin with.
 */
function ResumeFrom({
  run,
  failed,
  controls,
}: {
  readonly run: WorkflowRun;
  readonly failed: WorkflowRunStep;
  readonly controls: RunControls;
}): React.JSX.Element {
  const { t } = useTranslation();
  const names = [...new Set(run.steps.map((step) => step.step))];
  const batches = batchesOf(run);
  const [step, setStep] = useState(failed.step);
  const [item, setItem] = useState<string>(failed.item === null ? '' : String(failed.item.index));
  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded border border-border p-2 text-ui-sm"
      aria-label={t('workflow.resume.label')}
      onSubmit={(event) => {
        event.preventDefault();
        controls.remedy.mutate({
          error: failed.seq,
          action: 'resumeFrom',
          step,
          ...(item === '' ? {} : { item: Number(item) }),
        });
      }}
    >
      <Choice
        label={t('workflow.resume.step')}
        value={step}
        options={names.map((name) => [name, name] as const)}
        onChange={setStep}
      />
      {batches.length > 0 && (
        <Choice
          label={t('workflow.resume.batch')}
          value={item}
          options={[
            ['', t('workflow.resume.noBatch')] as const,
            ...batches.map((batch) => [String(batch.index), batchName(batch)] as const),
          ]}
          onChange={setItem}
        />
      )}
      <Button type="submit" disabled={controls.remedy.isPending}>
        {t('workflow.resume.apply')}
      </Button>
      <ErrorLine error={controls.remedy.error} />
    </form>
  );
}

/** A labelled choice among [options], each a value and its words. */
function Choice({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly (readonly [string, string])[];
  onChange(value: string): void;
}): React.JSX.Element {
  return (
    <label className="flex flex-col gap-1">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, words]) => (
          <option key={option} value={option}>
            {words}
          </option>
        ))}
      </select>
    </label>
  );
}
