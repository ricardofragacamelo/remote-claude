import { DomainError } from '@domain/shared';

/** No decision with that id — `404`. One of somebody else's is not this: it is `403` (D-08). */
export class DecisionNotFoundError extends DomainError {
  readonly code = 'DECISION_NOT_FOUND';
  readonly messageKey = 'decision.error.notFound';

  constructor(readonly decisionId: string) {
    super(`decision ${decisionId} not found`);
  }
}
