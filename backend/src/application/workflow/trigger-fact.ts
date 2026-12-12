import type { SessionFact } from '@application/shared';

/**
 * What a trigger reacts to (plan 32, B-17): a fact of a session, of a folder, of another run or a
 * click — said the same way, with what reaches `trigger.*` in a template (proposal §6.4).
 */
export interface TriggerFact {
  /** The `on` it is: `session.turnCompleted`, `files.changed`, `manual`… */
  readonly on: string;
  /** The occurrence: the same one twice starts one run (S-87). */
  readonly eventId: string;
  /** Whose: a workflow reacts only to its owner's facts. */
  readonly userId: string;
  /** How deep the chain that produced it is — 0 for a person's session (B-18). */
  readonly depth: number;
  /** The one workflow it is for — a watched folder belongs to one; `undefined` for every match. */
  readonly workflowId?: string;
  /** What reaches `trigger.*`. */
  readonly data: Readonly<Record<string, unknown>>;
  /** The run whose `workflow.run` step started this one (plan 32, B-28) — absent for any other. */
  readonly parentRunId?: string;
  /** The inputs a `workflow.run` step gave its child, checked against what it declares. */
  readonly inputs?: Readonly<Record<string, unknown>>;
}

/** The fields of the fact that reach `trigger.*`, by its name (proposal §6.4). */
function dataOf(fact: SessionFact): Readonly<Record<string, unknown>> {
  switch (fact.name) {
    case 'session.turnCompleted':
      return { session: fact.session, turn: fact.turn, lastMessage: fact.lastMessage };
    case 'session.closed':
      return { session: fact.session, reason: fact.reason };
    case 'session.questionAsked':
      return {
        session: fact.session,
        requestId: fact.requestId,
        questions: fact.interaction['questions'] ?? [],
        interaction: fact.interaction,
      };
    case 'session.planProposed':
      return {
        session: fact.session,
        requestId: fact.requestId,
        // The text of the plan — `markdown` in the interaction (plan 28, B-20).
        plan: fact.interaction['markdown'] ?? null,
        interaction: fact.interaction,
      };
    case 'tool.completed':
      return {
        session: fact.session,
        tool: fact.tool,
        kind: fact.tool.kind,
        status: fact.tool.status,
      };
    default:
      return { session: fact.session };
  }
}

/** A fact of a session, as a trigger reads it. */
export function triggerFactOf(fact: SessionFact): TriggerFact {
  return {
    on: fact.name,
    eventId: fact.eventId,
    userId: fact.session.userId,
    depth: fact.session.depth,
    data: dataOf(fact),
  };
}
