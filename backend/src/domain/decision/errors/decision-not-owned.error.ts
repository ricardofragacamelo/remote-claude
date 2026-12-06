import { DomainError } from '@domain/shared';

/** The decision is another person's — `403` (D-06): only its owner answers it. */
export class DecisionNotOwnedError extends DomainError {
  readonly code = 'DECISION_NOT_OWNED';
  readonly messageKey = 'decision.error.notOwned';

  constructor(readonly decisionId: string) {
    super(`decision ${decisionId} belongs to another user`);
  }
}
