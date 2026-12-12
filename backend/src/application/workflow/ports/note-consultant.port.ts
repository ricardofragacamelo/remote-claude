import type {
  ActionContext,
  ActionOutcome,
  PendingInteraction,
  StepSession,
  WaitFact,
} from './workflow-action.port';

/** What a batch's turn left: its output, and its session. */
export interface BatchTurn {
  readonly output: Readonly<Record<string, unknown>> | null;
  readonly session: StepSession | null;
}

/** What a batch keeps while the architect reads its note (plan 35, B-19). */
export interface Consulting extends BatchTurn {
  readonly asked: PendingInteraction;
  readonly architect: string;
}

/** What leaves the questions of a note to the person: the batch parks on them. */
export type NotePark = (asked: PendingInteraction) => Promise<ActionOutcome>;

/**
 * Who reads the open decisions of a batch's note before a person does, in `autonomous` (plan 35,
 * B-19): the architect of the profile. A port, so the step of a batch does not import it.
 */
export interface NoteConsultant {
  /** Opens the architect on [asked]; the step waits for its turn — `null` when there is nothing to ask. */
  consult(
    context: ActionContext,
    batch: BatchTurn,
    asked: PendingInteraction,
  ): Promise<ActionOutcome | null>;

  /** What the architect said: the batch goes on, or [park] leaves the questions to the person. */
  concluded(
    context: ActionContext,
    consulting: Consulting,
    fact: WaitFact,
    park: NotePark,
  ): Promise<ActionOutcome>;
}
