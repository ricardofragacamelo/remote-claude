import type { DecisionBlocks } from '../value-objects/decision-status.value-object';

/** What the order of the box reads of a decision. */
export interface Orderable {
  readonly id: string;
  readonly blocks: DecisionBlocks | null;
  readonly deadline: Date | null;
  readonly createdAt: Date;
  /** The card of a request of a session, when the decision projects one — `handledBy` while a workflow answers it. */
  readonly request?: Readonly<Record<string, unknown>> | null;
}

/**
 * The group of a decision in the box (D-15, D-25): what holds an execution, then the requests of the
 * sessions — a pending permission refuses by itself when its deadline passes, so it is the most urgent
 * of the middle —, then what holds an item, then the rest.
 */
const GROUP: Readonly<Record<DecisionBlocks | 'none', number>> = {
  run: 0,
  session: 1,
  item: 2,
  none: 3,
};

/** A request a workflow is answering waits for nobody yet: it goes last, after everything (plan 35, D-06). */
const ANSWERED_BY_A_WORKFLOW = 4;

/** The group a decision falls in. */
export function groupOf(decision: Orderable): number {
  if (decision.request?.['handledBy'] !== undefined) {
    return ANSWERED_BY_A_WORKFLOW;
  }
  return GROUP[decision.blocks ?? 'none'];
}

/**
 * The order of the open box: by group; the requests of the sessions by the shortest deadline; every
 * other group the oldest first; the id last, so two decisions of the same instant never swap.
 */
export function compareOpenDecisions(a: Orderable, b: Orderable): number {
  const byGroup = groupOf(a) - groupOf(b);
  if (byGroup !== 0) {
    return byGroup;
  }

  const byDeadline = a.blocks === 'session' ? instant(a.deadline) - instant(b.deadline) : 0;
  if (byDeadline !== 0) {
    return byDeadline;
  }

  const byAge = a.createdAt.getTime() - b.createdAt.getTime();
  return byAge !== 0 ? byAge : a.id.localeCompare(b.id);
}

/** A deadline as a number; none is the latest of all. */
function instant(deadline: Date | null): number {
  return deadline === null ? Number.MAX_SAFE_INTEGER : deadline.getTime();
}
