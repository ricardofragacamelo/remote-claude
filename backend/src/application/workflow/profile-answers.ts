import { decides, RESPOND_WITHIN_DEFAULT_MS } from '@domain/workflow';
import type { WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { Scheduler } from '@application/shared';
import type { Clock } from '@domain/shared';
import type { ActionContext, ActionOutcome, WaitFact } from './ports/workflow-action.port';
import type { QuestionAnswers, RunAnswerer } from './ports/question-answers.port';
import type {
  RunStepRecord,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
import type { ResponderAction } from './actions/responder-action';

/**
 * The architect and the reviewer of the profiles (plan 35, B-17, D-23): prompts for the agent, not
 * text for a person — in technical English, naming no engine. A workflow writes them over with
 * `responders` (B-20).
 */
export const PROFILE_ROLES = {
  architect:
    'You are the architect of this work. You answer the questions its sessions ask, on the ' +
    'person`s behalf, from the spec of the work, the project as it is, and what this run already ' +
    'decided. When the spec does not settle it, answer "unsure".',
  reviewer:
    'You are the reviewer of the plans of this work. Approve a plan that does what its batch asks, ' +
    'within the spec; reject one that does not, saying exactly what to change. When you cannot tell, ' +
    'answer "unsure".',
} as const;

/** How many times the reviewer may reject the plans of one batch before the person decides (D-21). */
export const REVIEW_CEILINGS: Readonly<Record<string, number>> = {
  reviewerThenHuman: 2,
  reviewer: 3,
};

/** A request of a session of a run, as a profile is asked to take it. */
export interface ProfileRequest {
  readonly runId: string;
  readonly sessionId: string;
  readonly requestId: string;
  readonly kind: 'question' | 'plan';
  readonly interaction: unknown;
  readonly workspace: string;
}

/** What a profile said of a request: taken by its architect or reviewer, or the person's. */
export type ProfileClaim =
  | { readonly kind: 'claimed'; readonly answerer: RunAnswerer; readonly respondWithinMs: number }
  | { readonly kind: 'none'; readonly reason: string };

/**
 * The sessions of the batch [sessionId] is one of — every attempt of it, so the refusals of its plans
 * count across them (B-18): the batch's own, or the run's when it runs no batches.
 */
export function batchSessions(run: StoredRun, sessionId: string): readonly string[] {
  const own = run.steps.findLast((entry) => entry.session?.id === sessionId);
  const batch = own?.item?.index ?? null;
  const sessions = run.steps
    .filter((entry) => (entry.item?.index ?? null) === batch)
    .flatMap((entry) =>
      entry.session === null || entry.session === undefined ? [] : [entry.session.id],
    );
  return [...new Set([...sessions, sessionId])];
}

/** What the run's executor gives a profile: the definition of the version a run pinned. */
export interface ProfileDefinitions {
  definitionOf(run: Pick<StoredRun, 'versionId'>): Promise<WorkflowDefinition | null>;
}

/** What a profile says it did — the log's, never the person's. */
export type ProfileObserver = (runId: string, requestId: string, said: string) => void;

/** What a workflow may write over the product's architect or reviewer, beside the role. */
const OVERRIDDEN = ['minConfidence', 'engine', 'model', 'effort'] as const;

/** The settings of the architect or the reviewer, the workflow's over the product's. */
function responderOf(
  definition: WorkflowDefinition,
  who: 'architect' | 'reviewer',
): Readonly<Record<string, unknown>> {
  const written = definition.responders[who] ?? {};
  const kept = Object.fromEntries(
    OVERRIDDEN.flatMap((name) => (written[name] === undefined ? [] : [[name, written[name]]])),
  );
  return { prompt: written.prompt ?? PROFILE_ROLES[who], lifetime: 'persistent', ...kept };
}

/**
 * The questions and the plans of a run's own sessions (plan 35, B-17, B-18): the run that owns the
 * session takes them, as its profile says — `supervised` leaves them to the person; `balanced` and
 * `autonomous` give questions to the architect and plans to the reviewer, the person getting a plan
 * after 2 refusals of its batch (`balanced`) or 3 (`autonomous`). The architect and the reviewer are
 * the responder of F3, run beside the batch, not as a step: the batch's own step goes on waiting for
 * its session, which waits for the answer.
 */
export class ProfileAnswers {
  private readonly working = new Map<string, { context: ActionContext; action: ResponderAction }>();

  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly definitions: ProfileDefinitions,
    private readonly actions: {
      readonly question: ResponderAction;
      readonly plan: ResponderAction;
    },
    private readonly answers: QuestionAnswers,
    private readonly scheduler: Scheduler,
    private readonly clock: Clock,
    private readonly observe: ProfileObserver,
  ) {}

  /** Whether [sessionId] is an architect or a reviewer of a profile, waiting for its turn. */
  isAnswering(sessionId: string): boolean {
    return this.working.has(sessionId);
  }

  async claim(request: ProfileRequest): Promise<ProfileClaim> {
    const run = await this.runs.read(request.runId, null);
    const definition = run === null ? null : await this.definitions.definitionOf(run);
    if (run === null || definition === null) {
      return { kind: 'none', reason: 'noRun' };
    }
    const line = request.kind === 'question' ? 'questions' : 'plans';
    const choice = decides(definition.autonomy, line);
    if (choice === 'human') {
      return { kind: 'none', reason: 'profile' };
    }
    if (await this.refusedEnough(run, request, choice)) {
      this.observe(run.id, request.requestId, 'refusedEnough');
      return { kind: 'none', reason: 'refusedEnough' };
    }
    const who = request.kind === 'question' ? 'architect' : 'reviewer';
    const answerer: RunAnswerer = {
      workflowId: run.workflowId ?? '',
      workflowName: run.workflowName,
      runId: run.id,
      step: who,
    };
    // After the claim is written: the request is the run's before its responder looks at it.
    this.scheduler.after(0, () => {
      void this.start(run, definition, request, who);
    });
    return { kind: 'claimed', answerer, respondWithinMs: RESPOND_WITHIN_DEFAULT_MS };
  }

  /**
   * Whether the reviewer of [request]'s batch refused its plans as often as [choice] lets it (D-21):
   * counted from the history, so a restart in the middle of a review counts what was written (S-101).
   */
  private async refusedEnough(
    run: StoredRun,
    request: ProfileRequest,
    choice: string,
  ): Promise<boolean> {
    const ceiling = REVIEW_CEILINGS[choice];
    if (ceiling === undefined) {
      return false;
    }
    const sessions = batchSessions(run, request.sessionId);
    return (await this.answers.refusals(sessions, run.id, 'reviewer')) >= ceiling;
  }

  /** A turn of an architect or a reviewer ended: what it said answers, or goes to the person. */
  async turnEnded(sessionId: string, fact: WaitFact): Promise<void> {
    const working = this.working.get(sessionId);
    if (working === undefined) {
      return;
    }
    this.working.delete(sessionId);
    const context = withSession(working.context, sessionId);
    const outcome = await working.action.resume(context, fact);
    this.observe(context.run.id, String(context.run.trigger['eventId']), outcome.kind);
  }

  private async start(
    run: StoredRun,
    definition: WorkflowDefinition,
    request: ProfileRequest,
    who: 'architect' | 'reviewer',
  ): Promise<void> {
    const action = request.kind === 'question' ? this.actions.question : this.actions.plan;
    const context = contextOf(run, definition, request, who, responderOf(definition, who));
    const outcome = await action.start(context);
    this.followed(context, action, outcome);
  }

  /** Where the responder is: waiting for its turn, for a place — or done already. */
  private followed(context: ActionContext, action: ResponderAction, outcome: ActionOutcome): void {
    if (outcome.kind !== 'waiting') {
      this.observe(context.run.id, String(context.run.trigger['eventId']), outcome.kind);
      return;
    }
    const session = outcome.session ?? null;
    if (outcome.wait.kind === 'turn' && session !== null) {
      this.working.set(session.id, { context: withSession(context, session.id), action });
      return;
    }
    const wakeAt = outcome.wait.wakeAt?.getTime() ?? 0;
    this.scheduler.after(Math.max(0, wakeAt - this.clock.now().getTime()), () => {
      void action.resume(context, { kind: 'time', reference: null, data: {} }).then((next) => {
        this.followed(context, action, next);
      });
    });
  }
}

/** The run, as the responder of a profile reads it: the request in its trigger, beside its batch. */
function contextOf(
  run: StoredRun,
  definition: WorkflowDefinition,
  request: ProfileRequest,
  who: 'architect' | 'reviewer',
  responder: Readonly<Record<string, unknown>>,
): ActionContext {
  const action = request.kind === 'question' ? 'question.answer' : 'plan.decide';
  const step: WorkflowStep = {
    name: who,
    action,
    fields: {
      responder: { ...responder, workspace: request.workspace, batch: batchOf(run, request) },
    },
    next: { kind: 'target', target: { kind: 'end' } },
    timeoutMs: null,
    maxVisits: 1,
    maxVisitsSaid: false,
    onError: 'fail',
    onExhausted: 'fail',
    notes: null,
    remediations: null,
    children: null,
    path: ['autonomy', who],
  };
  return {
    run: {
      ...run,
      trigger: {
        ...run.trigger,
        eventId: request.requestId,
        data: {
          requestId: request.requestId,
          interaction: request.interaction,
          session: { workspace: request.workspace },
        },
      },
    },
    definition,
    step,
    seq: -1,
    attempt: 1,
    visit: 1,
    item: null,
    scope: { run: { id: run.id } },
    resume: null,
    claimSession: () => Promise.resolve(),
  };
}

/** The batch the session of [request] works on, as the timeline of [run] says — `null` when none. */
function batchOf(run: StoredRun, request: ProfileRequest): string | null {
  const entry = run.steps.findLast((step) => step.session?.id === request.sessionId);
  const index = entry?.item?.index;
  return run.items.find((item) => item.index === index)?.label ?? entry?.item?.value ?? null;
}

/** [context] with the responder's own session in the timeline — what its `resume` reads. */
function withSession(context: ActionContext, sessionId: string): ActionContext {
  const entry = {
    seq: -1,
    step: context.step.name,
    session: { id: sessionId, conversation: null, title: null, workspace: null },
  } as unknown as RunStepRecord;
  return { ...context, run: { ...context.run, steps: [...context.run.steps, entry] } };
}
