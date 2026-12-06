import { useTranslation } from 'react-i18next';

import { PermissionRequestCard, useRemoteAnswer } from '@/features/permission';
import type { PermissionRequest } from '@/features/permission';
import { useSetPermissionMode } from '@/features/session';
import { DecisionEvidenceList } from './DecisionEvidenceList';
import type { SessionOpener } from './DecisionEvidenceList';
import type { Decision } from '../types/decision';

export interface ProjectedDecisionCardProps {
  readonly decision: Decision;
  readonly sessionId: string;
  readonly request: PermissionRequest;
  readonly onOpenSession: SessionOpener;
}

/**
 * A pending request of a session, in the box (B-14, D-02): the **session's own card** — the question,
 * the plan, the tool —, answered by the permission flow, attaching the session only to answer (D-26).
 */
export function ProjectedDecisionCard({
  decision,
  sessionId,
  request,
  onOpenSession,
}: ProjectedDecisionCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const remote = useRemoteAnswer(sessionId, request, useSetPermissionMode(sessionId));
  const end = remote.end;

  return (
    <article
      className="flex flex-col gap-2"
      aria-label={t(`decisions.source.${sourceKey(decision.source)}`)}
    >
      {/* The session's cards are items of its list of requests: here, a list of one. */}
      <ul className="list-none">
        <PermissionRequestCard
          request={remote.request}
          remainingMs={remote.remainingMs}
          onAnswer={remote.answer}
          onExtend={remote.extend}
          onPlanApproved={remote.onPlanApproved}
          question={{
            drafts: remote.drafts,
            onDraft: remote.saveDraft,
            onSubmit: remote.answerQuestion,
            onDecline: remote.declineQuestion,
          }}
        />
      </ul>
      <DecisionEvidenceList evidence={decision.evidence} onOpenSession={onOpenSession} />
      {end === null ? null : end.kind === 'refused' ? (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(end.error.messageKey, end.error.params)}
        </p>
      ) : (
        <p role="status" className="text-ui-sm text-muted-foreground">
          {t(`decisions.request.${end.kind}`)}
        </p>
      )}
    </article>
  );
}

/** The word for where a projected decision came from; a source this build does not know is a request. */
function sourceKey(source: string): 'question' | 'plan' | 'permission' {
  return source === 'question' || source === 'plan' ? source : 'permission';
}
