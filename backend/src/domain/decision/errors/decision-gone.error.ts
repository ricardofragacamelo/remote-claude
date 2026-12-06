import { DomainError } from '@domain/shared';
import type { DecisionGoneReason } from '../value-objects/decision-status.value-object';

/** The decision stopped waiting without an answer — withdrawn, cancelled or expired: `410`. */
export class DecisionGoneError extends DomainError {
  readonly code = 'DECISION_GONE';
  readonly messageKey = 'decision.error.gone';

  constructor(
    readonly decisionId: string,
    readonly reason: DecisionGoneReason,
  ) {
    super(`decision ${decisionId} is ${reason}`, { reason });
  }
}
