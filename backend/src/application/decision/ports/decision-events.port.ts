import type { DecisionView } from '../decision-view';

/**
 * What the box says on the internal bus (plan 31, B-06) — how whoever opened a decision learns its
 * answer without the box knowing them, how the push goes out and comes down, and how the screens that
 * follow the box hear of it. Publication never throws.
 */
export interface DecisionEvents {
  /** Something started waiting: a decision opened, or a request of a session projected. */
  opened(decision: DecisionView): void;
  /** Answered — by a person, from any screen, or by the deadline. */
  answered(decision: DecisionView): void;
  /** Stopped waiting with no answer: withdrawn, cancelled, expired — or a request that ended. */
  superseded(decision: DecisionView): void;
  /** Still waiting, still blocking, and nobody has seen it: a reminder is due (D-10). */
  reminded(decision: DecisionView, step: number): void;
}

export const DECISION_EVENTS = Symbol('DecisionEvents');
