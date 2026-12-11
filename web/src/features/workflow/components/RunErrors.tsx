import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunError, WorkflowRunStep } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { LearnMore } from '@/shared/components/LearnMore';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { errorsOf } from '../lib/batches';
import { keyOf, REMEDIATION_KEYS } from '../lib/labels';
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
}

/**
 * The errors of the run, the resolved ones included (S-183): each with its diagnosis, what was
 * applied to it — by whom, from where —, its log, and, while open, its remediations as buttons
 * (S-188); the ones that ask for something open a dialog first.
 */
export function RunErrors({ run, controls, onResumeFrom }: RunErrorsProps): React.JSX.Element {
  const { t } = useTranslation();
  const [asked, setAsked] = useState<AskedRemediation | null>(null);
  const [log, setLog] = useState<string | null>(null);
  const failed = errorsOf(run.steps);
  if (failed.length === 0) {
    return <p className="text-ui-sm">{t('workflow.panel.noErrors')}</p>;
  }
  const choose = (step: WorkflowRunStep, error: WorkflowRunError, action: string): void => {
    if (action === 'resumeFrom') {
      onResumeFrom();
    } else if (ASKING.has(action)) {
      setAsked({ seq: step.seq, step, error, action });
    } else {
      controls.remedy.mutate({ error: step.seq, action });
    }
  };

  return (
    <>
      <ul className="flex flex-col gap-2 text-ui-sm">
        {failed.map(({ step, error }) => (
          <li key={step.seq} className="flex flex-col gap-1 rounded border border-border p-2">
            <ErrorHead run={run} step={step} error={error} />
            {error.log !== null && (
              <Button variant="outline" className="self-start" onClick={() => setLog(error.log)}>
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
                    onClick={() => choose(step, error, action)}
                  >
                    {t(keyOf(REMEDIATION_KEYS, action, 'workflow.remediation.unknown'))}
                  </Button>
                ))}
                <LearnMore section="remediations" topic={t('workflow.topic.remediationsHeading')} />
              </div>
            )}
          </li>
        ))}
      </ul>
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
