import type { RunErrorDraft, WaitKind, WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { RunStepRecord, StoredRun } from './workflow-run.repository';

/** The session a step opened, as the timeline keeps it. */
export type StepSession = NonNullable<RunStepRecord['session']>;

/** What a step is run with (plan 32, B-19). */
export interface ActionContext {
  readonly run: StoredRun;
  readonly definition: WorkflowDefinition;
  readonly step: WorkflowStep;
  /** Its entry in the timeline. */
  readonly seq: number;
  readonly attempt: number;
  /** What templates and conditions read: `inputs`, `trigger`, `steps`, `run`, `workflow`, `now`. */
  readonly scope: Readonly<Record<string, unknown>>;
  /**
   * The conversation a `resumeConversation` opens again instead of a new one (S-114) — and the
   * prompt of the resumption is the action's to write.
   */
  readonly resume: StepSession | null;
  /**
   * Takes one session of the run's `maxSessions`, before the action opens it (S-106).
   *
   * @throws {RunLimitReachedError} the run has opened all it may — nothing was opened
   */
  claimSession(): Promise<void>;
}

/** A fact a waiting step was woken by: what it waited for, and what came with it. */
export interface WaitFact {
  readonly kind: WaitKind;
  /** The session, the decision, the child run the wait names. */
  readonly reference: string | null;
  readonly data: Readonly<Record<string, unknown>>;
}

/** What a step came to: done with an output, waiting for a fact, or failed with an error. */
export type ActionOutcome =
  | {
      readonly kind: 'succeeded';
      readonly output: Readonly<Record<string, unknown>> | null;
      readonly session?: StepSession | null;
    }
  | {
      readonly kind: 'waiting';
      readonly wait: { readonly kind: WaitKind; readonly reference: string | null };
      readonly session?: StepSession | null;
      /** The prompt it sent — kept in the timeline, never in a log. */
      readonly prompt?: string | null;
    }
  | {
      readonly kind: 'failed';
      readonly error: RunErrorDraft;
      readonly session?: StepSession | null;
    };

/**
 * What runs one `action` (plan 32, B-19): the extension point plans 34, 35 and 37 register theirs
 * at. `start` runs the step; a step that waits is woken by `resume`, with the fact it waited for.
 */
export interface ActionHandler {
  readonly action: string;
  start(context: ActionContext): Promise<ActionOutcome>;
  /** Without one, the fact is the output: the step succeeds with its data. */
  readonly resume?:
    ((context: ActionContext, fact: WaitFact) => Promise<ActionOutcome>) | undefined;
}

/** The run opened all the sessions it may (`maxSessions`) — the step fails before opening one more. */
export class RunLimitReachedError extends Error {
  constructor(readonly limit: number) {
    super(`the run reached its ${String(limit)} sessions`);
    this.name = 'RunLimitReachedError';
  }
}

/** The handlers of the actions, by name — one each; a second one for the same action is a bug. */
export class WorkflowActionRegistry {
  private readonly handlers = new Map<string, ActionHandler>();

  constructor(handlers: readonly ActionHandler[] = []) {
    for (const handler of handlers) {
      this.register(handler);
    }
  }

  register(handler: ActionHandler): void {
    if (this.handlers.has(handler.action)) {
      throw new Error(`the action ${handler.action} has a handler already`);
    }
    this.handlers.set(handler.action, handler);
  }

  handlerOf(action: string): ActionHandler | null {
    return this.handlers.get(action) ?? null;
  }

  actions(): readonly string[] {
    return [...this.handlers.keys()];
  }
}
