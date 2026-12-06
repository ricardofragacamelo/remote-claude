import type { UserId } from '@domain/auth';
import { DecisionNotFoundError, DecisionNotOwnedError } from '@domain/decision';
import type { Decision } from '@domain/decision';
import type { DecisionRepository } from './ports/decision.repository';

/**
 * The decision with that id.
 *
 * @throws {DecisionNotFoundError} none with that id
 */
export async function foundDecision(
  decisions: DecisionRepository,
  decisionId: string,
): Promise<Decision> {
  const decision = await decisions.find(decisionId);
  if (decision === null) {
    throw new DecisionNotFoundError(decisionId);
  }

  return decision;
}

/**
 * The decision with that id, if it is this person's.
 *
 * @throws {DecisionNotFoundError} none with that id
 * @throws {DecisionNotOwnedError} somebody else's
 */
export async function ownedDecision(
  decisions: DecisionRepository,
  decisionId: string,
  userId: UserId,
): Promise<Decision> {
  const decision = await foundDecision(decisions, decisionId);
  if (!decision.userId.equals(userId)) {
    throw new DecisionNotOwnedError(decisionId);
  }

  return decision;
}
