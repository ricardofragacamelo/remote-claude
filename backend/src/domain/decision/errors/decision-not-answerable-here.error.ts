import { DomainError } from '@domain/shared';

/** The path a projected decision is answered by. */
export const PROJECTED_ANSWER_ROUTE = 'permission.resolve';

/**
 * A projected permission request answered by the routes of the box — `409` (D-07).
 *
 * The request is valid; the path is another one. A pending request is answered by whoever watches
 * its session, through `permission.resolve`, and a second path would be a second gate in the fence
 * of the product (D-02). `params.route` names the path.
 */
export class DecisionNotAnswerableHereError extends DomainError {
  readonly code = 'DECISION_NOT_ANSWERABLE_HERE';
  readonly messageKey = 'decision.error.notAnswerableHere';
  readonly details = [{ field: 'id', rule: 'notAnswerableHere' }] as const;

  constructor(readonly decisionId: string) {
    super(`decision ${decisionId} is a projected permission request`, {
      route: PROJECTED_ANSWER_ROUTE,
    });
  }
}
