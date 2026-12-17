import type { QuestionAnswer } from '@domain/engine';
import type { Clock } from '@domain/shared';
import { interpolate, outputMismatch } from '@domain/workflow';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  WaitFact,
} from '../ports/workflow-action.port';
import type { QuestionAnswers, RunRecommendation } from '../ports/question-answers.port';
import {
  WorkflowSessionGoneError,
  WorkflowSessionNoCapacityError,
} from '../ports/workflow-sessions.port';
import type { WorkflowSessions } from '../ports/workflow-sessions.port';
import { itemAt } from '../run-items';
import type { Responders } from '../responders';
import { entrySession, recordField, waitingUntil } from './action-fields';
import {
  answererOf,
  outcomeOfAnswer,
  planCommand,
  requestIdOf,
  triggerDataOf,
} from './answer-actions';
import {
  answerDialect,
  questionResponderPrompt,
  questionsOf,
  reviewDialect,
  planReviewerPrompt,
} from './responder-prompt';
import type { ResponderContext, ResponderQuestion } from './responder-prompt';
import { promptedTurn, readOnlyOpening } from './session-actions';
import type { ReadOnlyAgent } from './session-actions';

/** How sure a responder said it was, weakest first (D-18). */
type Confidence = RunRecommendation['confidence'];
const CONFIDENCES: readonly Confidence[] = ['low', 'medium', 'high'];

/** Whether [confidence] reaches [minimum] — `medium` reaches `medium` (S-79). */
function reaches(confidence: Confidence, minimum: Confidence): boolean {
  return CONFIDENCES.indexOf(confidence) >= CONFIDENCES.indexOf(minimum);
}

/** How often a responder with no room looks again, within its `respondWithin` (D-17). */
export const RESPONDER_RETRY_MS = 5_000;

/** The longest `why` kept — the contract's bound. */
const WHY_MAX = 2_000;

/** The role a responder answers as when its step writes none. */
const DEFAULT_ROLES: Readonly<Record<string, string>> = {
  'question.answer': 'You are the architect of this project.',
  'plan.decide': 'You are the reviewer of this project`s plans.',
};

/** What a responder step is set with (B-13): the role, `persistent`, `unsure`, the confidence. */
interface ResponderSettings {
  readonly role: string;
  readonly persistent: boolean;
  readonly allowUnsure: boolean;
  readonly minConfidence: Confidence;
  readonly workspace: string;
  /** The agent it answers as, as written — the workflow's where not, then the agent's defaults. */
  readonly agent: ReadOnlyAgent;
}

/** A field of the responder with its templates filled from the run — `null` when not written. */
function filled(
  context: ActionContext,
  fields: Readonly<Record<string, unknown>>,
  name: string,
): string | null {
  const raw = fields[name];
  return typeof raw === 'string' ? interpolate(raw, context.scope) : null;
}

/** The folder of the session that asked — where the responder reads, unless its step says. */
function askedIn(context: ActionContext): string {
  const session = triggerDataOf(context.run)['session'];
  const own =
    typeof session === 'object' && session !== null
      ? (session as Readonly<Record<string, unknown>>)['workspace']
      : null;
  return typeof own === 'string' ? own : '';
}

function settingsOf(context: ActionContext): ResponderSettings {
  const fields = recordField(context.step, 'responder') ?? {};
  const minimum = fields['minConfidence'];
  return {
    role: filled(context, fields, 'prompt') ?? DEFAULT_ROLES[context.step.action] ?? '',
    persistent: fields['lifetime'] !== 'perRequest',
    allowUnsure: fields['allowUnsure'] !== false,
    minConfidence: minimum === 'low' || minimum === 'high' ? minimum : 'medium',
    workspace: filled(context, fields, 'workspace') ?? askedIn(context),
    agent: {
      engine: written(fields, 'engine'),
      model: written(fields, 'model'),
      effort: written(fields, 'effort'),
    },
  };
}

/** A setting of the responder as written — `null` when absent or empty. */
function written(fields: Readonly<Record<string, unknown>>, name: string): string | null {
  const raw = fields[name];
  return typeof raw === 'string' && raw.trim() !== '' ? raw : null;
}

/** What the responder read, for the record: the batch in course, when there is one. */
function contextOf(context: ActionContext, settings: ResponderSettings): ResponderContext {
  const item = itemAt(context.run, context.definition, context.step.name);
  // A responder of the profile answers beside a batch, not in its loop: the batch comes with it (B-17).
  const beside = recordField(context.step, 'responder')?.['batch'];
  const batch = item?.label ?? (typeof beside === 'string' ? beside : null);
  return { role: settings.role, workspace: settings.workspace, batch };
}

/** The answer of the responder, read from its structured output — or what was wrong with it. */
type Read =
  | { readonly kind: 'unsure' }
  | {
      readonly kind: 'answer';
      readonly answers: readonly QuestionAnswer[];
      readonly why: string | null;
      readonly confidence: Confidence;
    }
  | {
      readonly kind: 'decision';
      readonly decision: 'approve' | 'reject';
      readonly why: string | null;
      readonly confidence: Confidence;
    };

function whyOf(raw: Readonly<Record<string, unknown>>, field: string): string | null {
  const why = raw[field];
  return typeof why === 'string' && why.trim() !== '' ? why.trim().slice(0, WHY_MAX) : null;
}

/** The answers of a question the output holds, `unsure` when any of them says so. */
function readAnswers(
  questions: readonly ResponderQuestion[],
  raw: Readonly<Record<string, unknown>>,
): Read {
  const answers: QuestionAnswer[] = [];
  for (const question of questions) {
    const value = raw[question.id];
    const chosen = (Array.isArray(value) ? value : [value]).map(String);
    if (chosen.includes('unsure')) {
      return { kind: 'unsure' };
    }
    answers.push({ questionId: question.id, selected: chosen, other: null });
  }
  return {
    kind: 'answer',
    answers,
    why: whyOf(raw, 'why'),
    confidence: raw['confidence'] as Confidence,
  };
}

function readDecision(raw: Readonly<Record<string, unknown>>): Read | null {
  const decision = raw['decision'];
  if (decision === 'unsure') {
    return { kind: 'unsure' };
  }
  const why = whyOf(raw, 'reason');
  // A refusal says why — the agent reads it to try again; one that does not is not an answer.
  if (decision === 'reject' && why === null) {
    return null;
  }
  return {
    kind: 'decision',
    decision: decision as 'approve' | 'reject',
    why,
    confidence: raw['confidence'] as Confidence,
  };
}

/**
 * The responder of a question and the reviewer of a plan (plan 35, B-13…B-16): a session in
 * `read-only`, in the folder of the session that asked, told its role and the request delimited as
 * data, answering in structured output held to the options. A valid and confident answer answers;
 * anything else goes to the person with the responder's answer as a recommendation. One session per
 * question, which `persistent` reopens on the same conversation (D-16), closed when it answered — the
 * place is never held between questions. With no place, it looks again until its `respondWithin`
 * hands the request back (D-17).
 */
export class ResponderAction implements ActionHandler {
  constructor(
    readonly action: 'question.answer' | 'plan.decide',
    private readonly sessions: WorkflowSessions,
    private readonly answers: QuestionAnswers,
    private readonly responders: Responders,
    private readonly clock: Clock,
  ) {}

  start(context: ActionContext): Promise<ActionOutcome> {
    return this.open(context);
  }

  async resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    if (fact.kind === 'time') {
      return this.open(context);
    }
    return this.answered(context, fact);
  }

  private dialectOf(context: ActionContext, settings: ResponderSettings) {
    return this.action === 'question.answer'
      ? answerDialect(questionsOf(triggerDataOf(context.run)['interaction']), settings.allowUnsure)
      : reviewDialect(settings.allowUnsure);
  }

  private promptOf(context: ActionContext, settings: ResponderSettings): string {
    const interaction = triggerDataOf(context.run)['interaction'];
    const told = contextOf(context, settings);
    if (this.action === 'question.answer') {
      return questionResponderPrompt(told, questionsOf(interaction), settings.allowUnsure);
    }
    const markdown =
      typeof interaction === 'object' && interaction !== null
        ? (interaction as Readonly<Record<string, unknown>>)['markdown']
        : null;
    return planReviewerPrompt(
      told,
      typeof markdown === 'string' ? markdown : '',
      settings.allowUnsure,
    );
  }

  /** Opens the responder — or waits for a place, while the request is still the run's to answer. */
  private async open(context: ActionContext): Promise<ActionOutcome> {
    const requestId = requestIdOf(context.run);
    const state = this.answers.state(requestId, answererOf(context));
    if (state !== 'claimed') {
      return this.gone(state, 'noCapacity');
    }
    if (!this.responders.reserve()) {
      return this.later();
    }
    const settings = settingsOf(context);
    const key = `${context.run.workflowId}:${settings.workspace}`;
    const engine = settings.agent.engine ?? context.definition.engine;
    const resume =
      settings.persistent && this.sessions.canResume(engine)
        ? this.responders.conversationOf(key)
        : null;
    try {
      await context.claimSession();
      const opened = await this.opened(context, settings, resume);
      this.responders.opened(opened.sessionId, requestId);
      this.responders.remember(key, settings.persistent ? opened.conversation : null);
      return promptedTurn(
        this.sessions,
        opened,
        settings.workspace,
        context.run.userId,
        this.promptOf(context, settings),
      );
    } catch (error) {
      this.responders.release();
      if (error instanceof WorkflowSessionNoCapacityError) {
        return this.later();
      }
      return this.failed(requestId, 'open');
    }
  }

  /** The session, on the conversation kept when there is one — a new one when it is gone. */
  private async opened(
    context: ActionContext,
    settings: ResponderSettings,
    resume: { readonly engine: string; readonly id: string } | null,
  ) {
    const opening = readOnlyOpening(
      context,
      settings.workspace,
      this.dialectOf(context, settings),
      settings.agent,
    );
    try {
      return await this.sessions.open({ ...opening, resume });
    } catch (error) {
      if (resume !== null && error instanceof WorkflowSessionGoneError) {
        return this.sessions.open(opening);
      }
      throw error;
    }
  }

  /** No place now: looks again in a moment (S-122). */
  private later(): ActionOutcome {
    return waitingUntil(new Date(this.clock.now().getTime() + RESPONDER_RETRY_MS));
  }

  /** The responder failed: the request goes to the person, and the step fails with why (S-83). */
  private async failed(requestId: string, cause: string): Promise<ActionOutcome> {
    await this.answers.handOver(requestId, 'failed', null);
    return { kind: 'failed', error: { kind: 'sessionFailed', params: { cause } } };
  }

  /**
   * The request is no longer the run's: answered by somebody else — the step had nothing left to do
   * (S-65) —, or handed back by its deadline, with [why] in the record (S-77, S-82).
   */
  private gone(state: string, why: 'noCapacity' | 'timeout'): ActionOutcome {
    return state === 'settled'
      ? { kind: 'succeeded', output: { answeredBy: 'person' }, skipped: true }
      : {
          kind: 'failed',
          error: { kind: why === 'noCapacity' ? 'noCapacity' : 'timeout', params: {} },
        };
  }

  /** The turn ended: what the responder said becomes the answer, or the recommendation. */
  private async answered(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    const session = entrySession(context);
    if (session !== null) {
      this.responders.closed(session.id);
      await this.sessions.close(session.id, context.run.userId);
    }
    const requestId = requestIdOf(context.run);
    const state = this.answers.state(requestId, answererOf(context));
    if (state !== 'claimed') {
      return this.gone(state, 'timeout');
    }
    if (fact.kind !== 'turn' || fact.data['outcome'] !== 'completed') {
      return this.failed(requestId, String(fact.data['outcome'] ?? fact.kind));
    }
    const settings = settingsOf(context);
    const structured = fact.data['structured'];
    const read =
      outputMismatch(this.dialectOf(context, settings), structured) === null
        ? this.read(context, structured as Readonly<Record<string, unknown>>)
        : null;
    if (read === null) {
      await this.answers.handOver(requestId, 'invalidOutput', null);
      return { kind: 'failed', error: { kind: 'invalidOutput', params: {} } };
    }
    return this.decide(context, settings, read);
  }

  private read(context: ActionContext, raw: Readonly<Record<string, unknown>>): Read | null {
    return this.action === 'question.answer'
      ? readAnswers(questionsOf(triggerDataOf(context.run)['interaction']), raw)
      : readDecision(raw);
  }

  /** Answers when it is sure enough (D-18); otherwise the person decides, with the recommendation. */
  private async decide(
    context: ActionContext,
    settings: ResponderSettings,
    read: Read,
  ): Promise<ActionOutcome> {
    const requestId = requestIdOf(context.run);
    if (read.kind === 'unsure') {
      await this.answers.handOver(requestId, 'unsure', null);
      return { kind: 'succeeded', output: { answeredBy: 'responder', handedOver: 'unsure' } };
    }
    const recommendation: RunRecommendation =
      read.kind === 'answer'
        ? { answers: read.answers, why: read.why, confidence: read.confidence }
        : { decision: read.decision, why: read.why, confidence: read.confidence };
    const said = {
      ...(read.kind === 'answer'
        ? {
            answers: read.answers.map((answer) => ({
              questionId: answer.questionId,
              selected: [...answer.selected],
            })),
          }
        : { decision: read.decision }),
      ...(read.why === null ? {} : { why: read.why }),
      confidence: read.confidence,
      answeredBy: 'responder',
    };
    if (!reaches(read.confidence, settings.minConfidence)) {
      await this.answers.handOver(requestId, 'lowConfidence', recommendation);
      return { kind: 'succeeded', output: { ...said, handedOver: 'lowConfidence' } };
    }
    const result = await this.answers.answer(
      read.kind === 'answer'
        ? {
            requestId,
            answerer: answererOf(context),
            decision: 'allow',
            answers: read.answers,
            recommendation,
          }
        : { ...planCommand(context, requestId, read.decision, read.why), recommendation },
    );
    return outcomeOfAnswer(result, said);
  }
}
