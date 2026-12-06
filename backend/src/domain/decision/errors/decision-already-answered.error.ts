import { DomainError } from '@domain/shared';
import type {
  DecisionAuthor,
  DecisionChannel,
} from '../value-objects/decision-status.value-object';

/** Who won the race, as a second answer is told. */
export interface DecisionWinner {
  readonly answeredBy: DecisionAuthor;
  readonly answeredFrom: DecisionChannel | null;
  readonly answeredByDeviceId: string | null;
  readonly answeredAt: Date;
}

/**
 * Another answer got there first — `409`, with who, from where, from which device and when (D-16).
 *
 * Never a second event: the first answer is the answer. A client that reads its own device here
 * treats it as success — it is the same answer, sent again after a reconnect.
 */
export class DecisionAlreadyAnsweredError extends DomainError {
  readonly code = 'DECISION_ALREADY_ANSWERED';
  readonly messageKey = 'decision.error.alreadyAnswered';

  constructor(
    readonly decisionId: string,
    readonly winner: DecisionWinner,
  ) {
    super(`decision ${decisionId} was already answered`, {
      answeredBy: winner.answeredBy,
      answeredFrom: winner.answeredFrom,
      answeredByDeviceId: winner.answeredByDeviceId,
      answeredAt: winner.answeredAt.toISOString(),
    });
  }
}
