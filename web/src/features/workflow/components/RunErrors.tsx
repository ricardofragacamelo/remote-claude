import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunError, WorkflowRunStep } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { LearnMore } from '@/shared/components/LearnMore';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { errorsOf } from '../lib/batches';
import { keyOf, REMEDIATION_KEYS } from '../lib/labels';
import { DeliveryFailureLine } from './DeliveryFailureLine';
import { EvidenceDialog } from './EvidenceDialog';
import { RemediationDialog } from './RemediationDialog';
import type { AskedRemediation } from './RemediationDialog';

/** The remediations that ask for something before they apply (plan 34, B-32). */
const ASKING: ReadonlySet<string> = new Set([
  'retryWithGuidance',
  'grantRuleAndRetry',
  'editAndResume',
]);

export interface RunErrorsProps {
  readonly run: WorkflowRun;
  readonly controls: RunControls;
  /** `resumeFrom` is chosen on the timeline, by step and batch (D-30). */
  onResumeFrom(): void;
  /** `editAndResume` opens the editor on the version that ran (plan 36, B-25). */
  onEditAndResume?(step: WorkflowRunStep): void;
  /** "See in the flow": the step of the error, drawn (plan 36, B-26). */
  onSeeInFlow?(step: WorkflowRunStep): void;
}

/** What the remediations of a run's errors need: the choice of one, and the dialogs it opens. */
export interface ErrorRemedies {
  choose(step: WorkflowRunStep, error: WorkflowRunError, action: string): void;
  showLog(name: string): void;
  readonly dialogs: React.JSX.Element;
}

/**
 * The remediations of a run's errors (plan 34, B-32; plan 36, B-24): `resumeFrom` goes where the step
 * and the batch are chosen, `editAndResume` to the editor when there is one, the ones that ask for
 * something open a dialog first, the others apply at once.
 */
export function useErrorRemedies(
  run: WorkflowRun,
  controls: RunControls,
  onResumeFrom: (step: WorkflowRunStep) => void,
  onEditAndResume?: (step: WorkflowRunStep) => void,
): ErrorRemedies {
  const [asked, setAsked] = useState<AskedRemediation | null>(null);
  const [log, setLog] = useState<string | null>(null);
  const choose = (step: WorkflowRunStep, error: WorkflowRunError, action: string): void => {
    if (action === 'resumeFrom') {
      onResumeFrom(step);
    } else if (action === 'editAndResume' && onEditAndResume !== undefined) {
      onEditAndResume(step);
    } else if (ASKING.has(action)) {
      setAsked({ seq: step.seq, step, error, action });
    } else {
      controls.remedy.mutate({ error: step.seq, action });
    }
  };
  const dialogs = (
    <>
      {asked !== null && (
        <RemediationDialog
          run={run}
          asked={asked}
          controls={controls}
          onClose={() => setAsked(null)}
        />
      )}
      {log !== null && (
        <EvidenceDialog
          runId={run.id}
          evidence={{ kind: 'log', name: log }}
          onClose={() => setLog(null)}
        />
      )}
    </>
  );
  return { choose, showLog: setLog, dialogs };
}

/**
 * The errors of the run, the resolved ones included (S-183): each with its diagnosis, what was
 * applied to it — by whom, from where —, its log, and, while open, its remediations as buttons
 * (S-188); the ones that ask for something open a dialog first.
 */
export function RunErrors({
  run,
  controls,
  onResumeFrom,
  onEditAndResume,
  onSeeInFlow,
}: RunErrorsProps): React.JSX.Element {
  const { t } = useTranslation();
  const remedies = useErrorRemedies(run, controls, onResumeFrom, onEditAndResume);
  const failed = errorsOf(run.steps);
  if (failed.length === 0) {
    return <p className="text-ui-sm">{t('workflow.panel.noErrors')}</p>;
  }
  return (
    <>
      <ul className="flex flex-col gap-2 text-ui-sm">
        {failed.map(({ step, error }) => (
          <li key={step.seq} className="flex flex-col gap-1 rounded border border-border p-2">
            <ErrorEntry
              run={run}
              step={step}
              error={error}
              controls={controls}
              remedies={remedies}
            />
            {onSeeInFlow !== undefined && (
              <Button variant="outline" className="self-start" onClick={() => onSeeInFlow(step)}>
                {t('workflow.flow.see')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {remedies.dialogs}
    </>
  );
}

export interface ErrorEntryProps {
  readonly run: WorkflowRun;
  readonly step: WorkflowRunStep;
  readonly error: WorkflowRunError;
  readonly controls: RunControls;
  readonly remedies: ErrorRemedies;
}

/**
 * One error: what failed and why, its log, and — open, on a run of here — **only** the remediations
 * the server offers for it, each a button that is off while a remediation flies (S-122, S-125).
 */
export function ErrorEntry({
  run,
  step,
  error,
  controls,
  remedies,
}: ErrorEntryProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <ErrorHead run={run} step={step} error={error} />
      {error.log !== null && (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => remedies.showLog(error.log as string)}
        >
          {t('workflow.evidence.seeLog')}
        </Button>
      )}
      {error.open && run.origin === 'native' && (
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label={t('workflow.panel.remediations')}
        >
          {error.remediations.map((action) => (
            <Button
              key={action}
              variant="outline"
              disabled={controls.remedy.isPending}
              onClick={() => remedies.choose(step, error, action)}
            >
              {t(keyOf(REMEDIATION_KEYS, action, 'workflow.remediation.unknown'))}
            </Button>
          ))}
          <LearnMore section="remediations" topic={t('workflow.topic.remediationsHeading')} />
        </div>
      )}
    </>
  );
}

/** What failed, where, what the diagnosis found, and what was applied to it. */
function ErrorHead({
  run,
  step,
  error,
}: {
  readonly run: WorkflowRun;
  readonly step: WorkflowRunStep;
  readonly error: WorkflowRunError;
}): React.JSX.Element {
  const { t } = useTranslation();
  const applied = run.remediations.findLast((entry) => entry.errorSeq === step.seq) ?? null;
  const cause = error.diagnosis?.['probableCause'];
  return (
    <>
      <p className="font-medium">
        {t('workflow.panel.errorAt', {
          step: step.step,
          message: t(error.messageKey, error.params),
        })}
      </p>
      <DeliveryFailureLine error={error} />
      {!error.open && <p className="text-muted-foreground">{t('workflow.panel.errorResolved')}</p>}
      {error.details !== null && <pre className="whitespace-pre-wrap">{error.details}</pre>}
      {typeof cause === 'string' && <p>{t('workflow.panel.diagnosis', { cause })}</p>}
      {applied !== null && (
        <p role="status">
          {t(
            applied.from === 'mobile'
              ? 'workflow.panel.appliedMobile'
              : 'workflow.panel.appliedWeb',
            {
              action: t(keyOf(REMEDIATION_KEYS, applied.action, 'workflow.remediation.unknown')),
            },
          )}
        </p>
      )}
    </>
  );
}
