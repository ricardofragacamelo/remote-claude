import type { RunErrorDraft, WaitKind, WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { RunDecisionLink, RunStepRecord, StoredRun } from './workflow-run.repository';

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
  /**
   * The visit of the step its entry counts (plan 37, B-06) — what tells a step reached again by the
   * flow from the same step tried again: a delivery is keyed by it (`run, item, step, visit, channel`).
   */
  readonly visit: number;
  /** The batch the step runs for, inside a `foreach` — `null` outside one (plan 34). */
  readonly item: number | null;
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

/** A log a step leaves in the record of its run (plan 34, B-12): kept as it is, compressed. */
export interface RunLog {
  readonly name: string;
  readonly bytes: Uint8Array;
  /** How many bytes there were before the ceiling cut them. */
  readonly size: number;
  readonly truncated: boolean;
}

/** What a step came to: done with an output, waiting for a fact, or failed with an error. */
export type ActionOutcome =
  | {
      readonly kind: 'succeeded';
      readonly output: Readonly<Record<string, unknown>> | null;
      readonly session?: StepSession | null;
      readonly logs?: readonly RunLog[];
      /** Limits the step raised — the budget a preflight answer raised (plan 34, B-21). */
      readonly limits?: Readonly<Record<string, unknown>>;
      /**
       * The step had nothing left to do — the person answered the request first (plan 35, S-65): it
       * ends `skipped`, and the run goes on as after a success.
       */
      readonly skipped?: boolean;
    }
  | {
      readonly kind: 'waiting';
      readonly wait: {
        readonly kind: WaitKind;
        readonly reference: string | null;
        /**
         * When the step looks again by itself — the end of a `wait: { for }`, the next look at a
         * `wait: { until }` (S-143) — or absent, for a step that only a fact wakes.
         */
        readonly wakeAt?: Date | null;
      };
      /** The decision of the box the step opened, linked to the run (D-27). */
      readonly decision?: RunDecisionLink;
      readonly session?: StepSession | null;
      /** The prompt it sent — kept in the timeline, never in a log. */
      readonly prompt?: string | null;
      /** What it keeps while it waits — the questions of a preflight, read again when it wakes. */
      readonly output?: Readonly<Record<string, unknown>>;
    }
  | {
      readonly kind: 'failed';
      readonly error: RunErrorDraft;
      readonly session?: StepSession | null;
      /** What it did before it failed — a verification's summary, read by the step that fixes it. */
      readonly output?: Readonly<Record<string, unknown>>;
      readonly logs?: readonly RunLog[];
      /**
       * Past its `onError` (plan 34, B-14): the same failure again, or a diagnosis — trying once
       * more would learn nothing; the batch fails, and its loop says what that does.
       */
      readonly escalate?: boolean;
    }
  | {
      /**
       * A `foreach` or a `repeat` (plan 34, B-06, B-07): the engine runs the steps of the loop once
       * per batch — the ones listed, or one more each iteration until `until` holds.
       */
      readonly kind: 'enter';
      readonly loop: LoopEntry;
    }
  | {
      /** A person said no to the run going on — a list of batches rejected (plan 34, S-35). */
      readonly kind: 'stop';
      readonly output: Readonly<Record<string, unknown>> | null;
    };

/** A batch a `foreach` starts with: what it is, and who wrote it (D-07). */
export interface NewItem {
  readonly label: string;
  readonly labelOrigin: 'user' | 'agent';
  readonly value: unknown;
}

/** What a loop step starts: the batches of a `foreach`, or the iterations of a `repeat`. */
export type LoopEntry =
  | {
      readonly kind: 'foreach';
      readonly items: readonly NewItem[];
      /** `skip`, `stop` or `escalate` — what a batch that fails does to the rest. */
      readonly onItemFailure: 'skip' | 'stop' | 'escalate';
    }
  | { readonly kind: 'repeat'; readonly maxIterations: number };

/**
 * What runs one `action` (plan 32, B-19): the extension point plans 34, 35 and 37 register theirs
 * at. `start` runs the step; a step that waits is woken by `resume`, with the fact it waited for.
 */
export interface ActionHandler {
  readonly action: string;
  start(context: ActionContext): Promise<ActionOutcome>;
  /**
   * Whether a step of this action left `running` by a process that stopped is acted on again at the
   * next boot, instead of interrupted (plan 37, D-16) — only for an action whose own record makes the
   * second time safe: the delivery of an `email.send` finds itself by its key.
   */
  readonly redoAfterRestart?: boolean;
  /** Without one, the fact is the output: the step succeeds with its data. */
  readonly resume?:
    ((context: ActionContext, fact: WaitFact) => Promise<ActionOutcome>) | undefined;
  /**
   * The session of the step asked a person and its `holdFor` ran out (plan 34, B-24): it parks —
   * closed, its conversation kept, the question a decision of the run. Only the steps that hold a
   * session have it.
   */
  readonly park?:
    | ((context: ActionContext, interaction: PendingInteraction) => Promise<ActionOutcome>)
    | undefined;
}

/**
 * What a session of a run asked a person and still waits for (plan 34, B-24): a question, a plan to
 * approve or a tool outside the rules — what the run asks again when the session parks, and what the
 * reopened conversation is told of the answer.
 */
export interface PendingInteraction {
  readonly requestId: string;
  readonly kind: 'question' | 'plan' | 'permission';
  /** A question: each one, its options by label. */
  readonly questions?: readonly {
    readonly prompt: string;
    readonly multiSelect: boolean;
    readonly options: readonly string[];
    /** The option recommended, as written, and why — the questions of a note say them (B-25). */
    readonly recommended?: string | null;
    readonly why?: string | null;
  }[];
  /** The questions came in a note, the turn over: the batch waits — and the run, when [blocksRun]. */
  readonly fromNote?: boolean;
  readonly blocksRun?: boolean;
  /** A plan: its text. */
  readonly plan?: string;
  /**
   * A tool outside the rules: its kind, what it would act on, and the pattern of the rule that lets
   * the same call run in the reopened session (D-01).
   */
  readonly permission?: {
    readonly kind: string;
    readonly subject: string;
    readonly pattern: string;
  };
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

  /**
   * Puts [handler] in place of the one its action has — what a suite scripts the engine with against
   * the real application. @returns the one it replaced
   */
  replace(handler: ActionHandler): ActionHandler | null {
    const previous = this.handlers.get(handler.action) ?? null;
    this.handlers.set(handler.action, handler);
    return previous;
  }

  handlerOf(action: string): ActionHandler | null {
    return this.handlers.get(action) ?? null;
  }

  actions(): readonly string[] {
    return [...this.handlers.keys()];
  }
}
