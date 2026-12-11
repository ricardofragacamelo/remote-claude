import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowHandoff,
  WorkflowRun,
  WorkflowRunItem,
  WorkflowRunStep,
  WorkflowVerification,
} from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { LearnMore } from '@/shared/components/LearnMore';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { decisionsOf, stepsOf } from '../lib/batches';
import { decisionTitle } from '../lib/run-text';
import { BatchControls } from './BatchControls';
import { EvidenceDialog } from './EvidenceDialog';
import type { RunEvidence } from './EvidenceDialog';

export interface BatchDetailProps {
  readonly run: WorkflowRun;
  readonly item: WorkflowRunItem;
  readonly controls: RunControls;
  onWatchSession(session: { readonly id: string; readonly folder: string }): void;
}

/**
 * What a batch left, opened (plan 34, B-31, S-182): the handoff note, the verification and its log,
 * the diff of its commit, the decisions it opened and its sessions — "Watch" on the one at work —, and
 * the controls of the batch (B-32).
 */
export function BatchDetail({
  run,
  item,
  controls,
  onWatchSession,
}: BatchDetailProps): React.JSX.Element {
  const { t } = useTranslation();
  const [evidence, setEvidence] = useState<RunEvidence | null>(null);
  const steps = stepsOf(run, item);
  const decisions = decisionsOf(run, steps);

  return (
    <div className="flex flex-col gap-3 border-t border-border p-2">
      {item.status === 'blocked' && (
        <p role="note" className="flex flex-wrap items-center gap-2">
          {t('workflow.batches.parked')}
          <LearnMore section="parking" topic={t('workflow.topic.parkingHeading')} />
        </p>
      )}
      {item.handoff !== null && <HandoffNote handoff={item.handoff} />}
      {item.verification !== null && (
        <Verification
          verification={item.verification}
          onLog={(name) => setEvidence({ kind: 'log', name })}
        />
      )}
      {item.commit !== null && item.commit.reverted !== true && (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => setEvidence({ kind: 'diff', item: item.index })}
        >
          {t('workflow.evidence.seeDiff')}
        </Button>
      )}
      {decisions.length > 0 && (
        <section aria-label={t('workflow.panel.decisions')}>
          <h4 className="font-medium">{t('workflow.panel.decisions')}</h4>
          <ul>
            {decisions.map((decision) => (
              <li key={decision.id}>{decisionTitle(t, decision)}</li>
            ))}
          </ul>
        </section>
      )}
      <BatchSessions steps={steps} onWatchSession={onWatchSession} />
      <BatchControls run={run} item={item} controls={controls} />
      {evidence !== null && (
        <EvidenceDialog runId={run.id} evidence={evidence} onClose={() => setEvidence(null)} />
      )}
    </div>
  );
}

/** What the verification of a batch came to, and its whole log (S-182, S-194). */
function Verification({
  verification,
  onLog,
}: {
  readonly verification: WorkflowVerification;
  onLog(name: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const log = verification.log ?? null;
  return (
    <section aria-label={t('workflow.batches.verification')}>
      <h4 className="flex items-center gap-2 font-medium">
        {t('workflow.batches.verification')}
        <LearnMore section="verification" topic={t('workflow.topic.verificationHeading')} />
      </h4>
      <pre className="whitespace-pre-wrap text-ui-xs">{verification.summary}</pre>
      {log !== null && (
        <Button variant="outline" onClick={() => onLog(log)}>
          {t('workflow.evidence.seeLog')}
        </Button>
      )}
    </section>
  );
}

/** The sessions a batch opened, each opened in the panel of its folder by "Watch" (S-186). */
function BatchSessions({
  steps,
  onWatchSession,
}: {
  readonly steps: readonly WorkflowRunStep[];
  onWatchSession(session: { readonly id: string; readonly folder: string }): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const sessions = steps.flatMap((step) => {
    const folder = step.session?.workspace ?? null;
    return step.session === null || folder === null
      ? []
      : [{ id: step.session.id, folder, step: step.step }];
  });
  if (sessions.length === 0) {
    return null;
  }
  return (
    <section aria-label={t('workflow.batches.sessions')}>
      <h4 className="font-medium">{t('workflow.batches.sessions')}</h4>
      <ul className="flex flex-col gap-1">
        {sessions.map((session) => (
          <li key={`${session.step}-${session.id}`} className="flex items-center gap-2">
            <span>{session.step}</span>
            <Button
              variant="outline"
              onClick={() => onWatchSession({ id: session.id, folder: session.folder })}
            >
              {t('workflow.panel.watch')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The words of how a batch ended, as its note says it. */
const NOTE_STATUS_KEYS: Readonly<Record<string, string>> = {
  done: 'workflow.note.done',
  partial: 'workflow.note.partial',
  blocked: 'workflow.note.blocked',
};

/** The parts of a note, each a list — shown only when it says something. */
const NOTE_PARTS = [
  ['filesChanged', 'workflow.note.filesChanged'],
  ['decisionsTaken', 'workflow.note.decisionsTaken'],
  ['remaining', 'workflow.note.remaining'],
  ['openIssues', 'workflow.note.openIssues'],
] as const;

/** The handoff note of a batch, as the agent wrote it — text, never markup (D-06). */
export function HandoffNote({ handoff }: { readonly handoff: WorkflowHandoff }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <section aria-label={t('workflow.note.title')} className="flex flex-col gap-1">
      <h4 className="font-medium">
        {t('workflow.note.heading', {
          status: t(NOTE_STATUS_KEYS[handoff.status] ?? 'workflow.note.done'),
        })}
      </h4>
      <p className="whitespace-pre-wrap">{handoff.summary}</p>
      {NOTE_PARTS.map(([part, label]) =>
        handoff[part].length === 0 ? null : (
          <div key={part}>
            <h5 className="text-ui-xs text-muted-foreground">{t(label)}</h5>
            <ul className="list-inside list-disc">
              {handoff[part].map((line, index) => (
                <li key={`${part}-${String(index)}`}>{line}</li>
              ))}
            </ul>
          </div>
        ),
      )}
    </section>
  );
}
