/**
 * The facts of a session on the internal bus (plan 32, B-15): what a workflow's trigger reacts to.
 * Named `<module>.<fact in the past>`, as the events on the wire; the payload is the domain's, never
 * a frame of the WebSocket. Published by `session`, which never learns who listens.
 */

export const SESSION_STARTED_FACT = 'session.started';
export const SESSION_TURN_COMPLETED_FACT = 'session.turnCompleted';
export const SESSION_CLOSED_FACT = 'session.closed';
export const SESSION_QUESTION_ASKED_FACT = 'session.questionAsked';
export const SESSION_PLAN_PROPOSED_FACT = 'session.planProposed';
export const TOOL_COMPLETED_FACT = 'tool.completed';

/** Every name a session fact has. */
export const SESSION_FACT_NAMES = [
  SESSION_STARTED_FACT,
  SESSION_TURN_COMPLETED_FACT,
  SESSION_CLOSED_FACT,
  SESSION_QUESTION_ASKED_FACT,
  SESSION_PLAN_PROPOSED_FACT,
  TOOL_COMPLETED_FACT,
] as const;

export type SessionFactName = (typeof SESSION_FACT_NAMES)[number];

/** The session a fact is about: where, on what, for whom, and who opened it. */
export interface SessionFactSubject {
  readonly id: string;
  readonly userId: string;
  readonly workspace: string;
  readonly engine: string;
  readonly conversation: { readonly engine: string; readonly id: string } | null;
  readonly origin: 'human' | 'workflow' | 'builder';
  readonly workflowRunId: string | null;
  readonly item: number | null;
  readonly depth: number;
}

/** A fact as the session hands it over — the bus stamps the `eventId`. */
export type SessionFactDraft =
  | {
      readonly name: typeof SESSION_STARTED_FACT;
      readonly at: Date;
      readonly session: SessionFactSubject;
    }
  | {
      readonly name: typeof SESSION_TURN_COMPLETED_FACT;
      readonly at: Date;
      readonly session: SessionFactSubject;
      readonly turn: {
        readonly turnId: string;
        readonly outcome: string;
        /** A decimal string, when the engine reports a cost. */
        readonly costUsd: string | null;
        readonly durationMs: number;
        /** The structured output of the turn, when the session was opened with a schema (plan 32, D-25). */
        readonly structured: Readonly<Record<string, unknown>> | null;
        /** The engine gave up producing an output the schema accepts (plan 32, D-25). */
        readonly outputInvalid: boolean;
      };
      /** The text the agent ended the turn with — what a `where` reads; never in a log. */
      readonly lastMessage: string | null;
    }
  | {
      readonly name: typeof SESSION_CLOSED_FACT;
      readonly at: Date;
      readonly session: SessionFactSubject;
      readonly reason: string;
    }
  | {
      readonly name: typeof SESSION_QUESTION_ASKED_FACT | typeof SESSION_PLAN_PROPOSED_FACT;
      readonly at: Date;
      readonly session: SessionFactSubject;
      readonly requestId: string;
      /** The canonical interaction — the questions, or the plan. */
      readonly interaction: Readonly<Record<string, unknown>>;
    }
  | {
      readonly name: typeof TOOL_COMPLETED_FACT;
      readonly at: Date;
      readonly session: SessionFactSubject;
      readonly tool: {
        readonly toolUseId: string;
        /** The canonical kind, when the start of the call said it. */
        readonly kind: string | null;
        readonly status: string;
      };
    };

/** A fact on the bus: the draft, with the id of the occurrence a trigger is idempotent by (S-87). */
export type SessionFact = SessionFactDraft & { readonly eventId: string };
