import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import type { PermissionOutcome, WorkflowRef } from '../types/permission';

/** How a request was settled, in words: by the deadline, by a rule, by Permitir tudo, by this screen, or by whom. */
function sentenceOf(outcome: PermissionOutcome, t: TFunction): string {
  const decision = t(`permission.verdict.${outcome.decision}`);

  if (outcome.auto) {
    return automaticSentence(outcome, t);
  }

  if (outcome.answeredHere) {
    return t('permission.outcome.byYou', { decision });
  }

  // A decision a person made always has an author; one the server sent without one names nobody
  // rather than leaving a blank (plan 03).
  const who = outcome.resolvedBy ?? t('permission.outcome.somebody');

  switch (outcome.resolvedFrom) {
    case 'mobile':
      return t('permission.outcome.onPhone', { decision, who });
    case 'web':
      return t('permission.outcome.inBrowser', { decision, who });
    default:
      return t('permission.outcome.by', { decision, who });
  }
}

/** Why nobody was asked about a refusal: the deadline passed, the session is read-only, or a rule. */
const AUTOMATIC_REFUSALS: Readonly<Record<NonNullable<PermissionOutcome['via']> | 'none', string>> =
  {
    none: 'permission.outcome.expired',
    readOnly: 'permission.outcome.readOnly',
    rule: 'permission.outcome.ruleDenied',
    allowAll: 'permission.outcome.ruleDenied',
    sessionPolicy: 'permission.outcome.ruleDenied',
    rulesOnly: 'permission.outcome.rulesOnly',
    workflow: 'permission.outcome.ruleDenied',
  };

/** Who answered yes in advance: Permitir tudo, the list of a workflow's session (plan 32, B-27), or a rule. */
const AUTOMATIC_APPROVALS: Readonly<
  Record<NonNullable<PermissionOutcome['via']> | 'none', string>
> = {
  none: 'permission.outcome.rule',
  readOnly: 'permission.outcome.rule',
  rule: 'permission.outcome.rule',
  allowAll: 'permission.outcome.allowAll',
  sessionPolicy: 'permission.outcome.sessionPolicy',
  rulesOnly: 'permission.outcome.rule',
  workflow: 'permission.outcome.rule',
};

/**
 * A decision nobody made: the deadline's refusal, a read-only session's refusal (plan 28, B-26),
 * Permitir tudo's yes, the policy of a workflow's session (plan 32, B-27), or a rule's answer — and an automatic yes this build cannot name reads as a
 * rule, the sentence there was before the mode existed (plan 23, S-81, S-82).
 */
function automaticSentence(outcome: PermissionOutcome, t: TFunction): string {
  if (outcome.decision === 'deny') {
    return t(AUTOMATIC_REFUSALS[outcome.via ?? 'none']);
  }

  return t(AUTOMATIC_APPROVALS[outcome.via ?? 'none']);
}

/**
 * The line the card of a request becomes once it is settled (plan 09, B-23): "allowed by you",
 * "refused — nobody answered in time", "allowed on a phone by X", "allowed by one of your rules". A
 * card that simply vanished would read as a bug — a request answered on a phone leaves on its own.
 */
export function PermissionOutcomeLine({
  outcome,
}: {
  readonly outcome: PermissionOutcome;
}): React.JSX.Element {
  const { t } = useTranslation();
  const workflow = outcome.via === 'workflow' ? outcome.answeredBy : null;

  if (workflow !== null) {
    return <AnsweredByWorkflow outcome={outcome} workflow={workflow} />;
  }

  return <p className="ml-5 text-ui-xs text-muted-foreground">{sentenceOf(outcome, t)}</p>;
}

/**
 * A question or a plan a workflow answered (plan 35, B-21, S-105): "answered by the workflow «name»",
 * with the run it answered in a link away — as a rule and Permitir tudo say their own.
 */
function AnsweredByWorkflow({
  outcome,
  workflow,
}: {
  readonly outcome: PermissionOutcome;
  readonly workflow: WorkflowRef;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <p className="ml-5 text-ui-xs text-muted-foreground">
      {t('permission.workflow.answered', {
        decision: t(`permission.verdict.${outcome.decision}`),
        workflow: workflow.workflowName,
      })}
      {workflow.runId === null ? null : (
        <a className="ml-2 underline" href={`/workflows/runs/${workflow.runId}`}>
          {t('permission.workflow.openRun')}
        </a>
      )}
    </p>
  );
}
