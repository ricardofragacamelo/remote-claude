import type { Decision } from '../types/decision';
import type { SessionOpener } from './DecisionEvidenceList';
import { OpenedDecisionCard } from './OpenedDecisionCard';
import { ProjectedDecisionCard } from './ProjectedDecisionCard';

export interface DecisionCardProps {
  readonly decision: Decision;
  readonly onOpenSession: SessionOpener;
}

/**
 * One decision of the box (B-14): a pending request of a session is drawn with the session's own card
 * (D-02); every other decision with the card of the box. The screen never knows which path answers.
 */
export function DecisionCard({ decision, onOpenSession }: DecisionCardProps): React.JSX.Element {
  const { request, session } = decision;

  return request !== null && session !== null && decision.status === 'open' ? (
    <ProjectedDecisionCard
      decision={decision}
      sessionId={session}
      request={request}
      onOpenSession={onOpenSession}
    />
  ) : (
    <OpenedDecisionCard decision={decision} onOpenSession={onOpenSession} />
  );
}
