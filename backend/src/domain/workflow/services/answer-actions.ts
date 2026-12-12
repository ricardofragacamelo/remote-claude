import type { EngineCapabilities } from '@domain/engine';
import { QUESTION_LIMITS } from '@domain/engine';
import { isRecord } from '@domain/shared';
import { parseDuration } from '../value-objects/duration.value-object';
import type { WorkflowStep } from '../value-objects/workflow-definition.value-object';
import type { IssuePath } from '../value-objects/workflow-issue.value-object';

/** The actions that answer a question or a plan of a session (plan 35, ADR-030). */
export const ANSWER_ACTIONS: ReadonlySet<string> = new Set(['question.answer', 'plan.decide']);

/** The trigger each one answers — anything else never has a request to answer (S-44). */
const TRIGGER_OF: Readonly<Record<string, string>> = {
  'question.answer': 'session.questionAsked',
  'plan.decide': 'session.planProposed',
};

/** How long a workflow answers within, when its step says nothing (D-04): 3 min. */
export const RESPOND_WITHIN_DEFAULT_MS = 180_000;

/** The longest it may (D-04) — the question's own deadline of before: 10 min. */
export const RESPOND_WITHIN_MAX_MS = 600_000;

/** The modes a plan a workflow approved may go on in (D-14): never Permitir tudo. */
export const THEN_MODES: readonly string[] = ['ask', 'acceptEdits'];

/** How long [step] answers within: its `respondWithin`, or the default — never past the ceiling. */
export function respondWithinOf(step: WorkflowStep): number {
  const said = step.fields['respondWithin'];
  const ms = typeof said === 'string' ? parseDuration(said) : null;
  return Math.min(ms ?? RESPOND_WITHIN_DEFAULT_MS, RESPOND_WITHIN_MAX_MS);
}

/** A warning a check found: the step saves, and runs as it can. */
export type AnswerWarn = (
  path: IssuePath,
  messageKey: string,
  params: Readonly<Record<string, unknown>>,
) => void;

/** An error a check found: where, and its key. */
export type AnswerReport = (
  path: IssuePath,
  messageKey: string,
  params: Readonly<Record<string, unknown>>,
) => void;

/** What checking one answer step needs to know of the rest of the workflow. */
export interface AnswerStepContext {
  readonly trigger: string;
  /** An answer step that runs before this one on the same path, when there is one (S-45). */
  readonly earlier: string | null;
  /** The engine the responder runs on, and what it can do — `null` when it is not registered. */
  readonly responderEngine: string;
  readonly responderCapabilities: EngineCapabilities | null;
}

/**
 * The rules of an answer step (plan 35, B-09), beyond its shape: the trigger it answers, one answer
 * per path, the ceiling of `respondWithin`, a responder only on an engine with structured output,
 * never Permitir tudo after a plan, a refusal that says why, and fixed answers that could fit a
 * question. Whether they fit the real one is known only when it is asked — an error of the step.
 */
export function checkAnswerStep(
  step: WorkflowStep,
  context: AnswerStepContext,
  report: AnswerReport,
  warn: AnswerWarn = noWarning,
): void {
  if (!ANSWER_ACTIONS.has(step.action)) {
    return;
  }
  checkPlace(step, context, report);
  checkResponder(step, context, report, warn);
  if (step.action === 'plan.decide') {
    checkPlanDecision(step, report);
  } else {
    checkFixedAnswers(step, report);
  }
}

/** Where the step answers from: the trigger it answers, one answer per path, its ceiling. */
function checkPlace(step: WorkflowStep, context: AnswerStepContext, report: AnswerReport): void {
  const at = step.path;
  if (TRIGGER_OF[step.action] !== context.trigger) {
    report([...at, 'action'], 'workflow.error.answerActionNotForTrigger', {
      action: step.action,
      trigger: context.trigger,
    });
  }
  if (context.earlier !== null) {
    report([...at, 'action'], 'workflow.error.answerTwice', {
      step: context.earlier,
    });
  }
  const within = step.fields['respondWithin'];
  const ms = typeof within === 'string' ? parseDuration(within) : null;
  if (ms !== null && ms > RESPOND_WITHIN_MAX_MS) {
    report([...at, 'respondWithin'], 'workflow.error.respondWithinTooLong', {
      max: '10m',
    });
  }
}

/**
 * A responder needs an engine that answers in a fixed shape (D-20); `persistent` on one that cannot
 * reopen a conversation starts a new one at each question (S-75).
 */
function checkResponder(
  step: WorkflowStep,
  context: AnswerStepContext,
  report: AnswerReport,
  warn: AnswerWarn,
): void {
  if (
    step.fields['responder'] !== undefined &&
    context.responderCapabilities !== null &&
    !context.responderCapabilities.structuredOutput
  ) {
    report([...step.path, 'responder'], 'workflow.error.responderNeedsStructuredOutput', {
      engine: context.responderEngine,
    });
  }
  const responder = step.fields['responder'];
  if (
    isRecord(responder) &&
    responder['lifetime'] !== 'perRequest' &&
    context.responderCapabilities !== null &&
    !context.responderCapabilities.resume
  ) {
    warn([...step.path, 'responder'], 'workflow.warning.responderNotPersistent', {
      engine: context.responderEngine,
    });
  }
}

function noWarning(): void {
  // A caller that reads no warning.
}

function checkPlanDecision(step: WorkflowStep, report: AnswerReport): void {
  const mode = step.fields['thenMode'];
  if (typeof mode === 'string' && !THEN_MODES.includes(mode)) {
    report([...step.path, 'thenMode'], 'workflow.error.thenModeNotAllowed', {
      mode,
    });
  }
  const reason = step.fields['reason'];
  if (
    step.fields['decision'] === 'reject' &&
    (typeof reason !== 'string' || reason.trim() === '')
  ) {
    report([...step.path, 'reason'], 'workflow.error.rejectWithoutReason', {});
  }
}

/** The answers a step writes, by question: a label, a list of labels, or `{ other }` (D-10, D-13). */
function checkFixedAnswers(step: WorkflowStep, report: AnswerReport): void {
  const answers = step.fields['answers'];
  if (!isRecord(answers)) {
    return;
  }
  const at = [...step.path, 'answers'];
  const entries = Object.entries(answers);
  if (entries.length === 0 || entries.length > QUESTION_LIMITS.questions) {
    report(at, 'workflow.error.answersCount', {
      max: QUESTION_LIMITS.questions,
    });
  }
  for (const [question, value] of entries) {
    const problem = answerProblem(value);
    if (problem !== null) {
      report([...at, question], 'workflow.error.answerInvalid', {
        question,
        rule: problem,
      });
    }
  }
}

/** What is wrong with one fixed answer, or `null`. */
function answerProblem(value: unknown): string | null {
  if (typeof value === 'string') {
    return labelProblem(value);
  }
  if (Array.isArray(value)) {
    if (value.length === 0 || value.length > QUESTION_LIMITS.optionsMax) {
      return 'choices';
    }
    return value.map(labelProblem).find((problem) => problem !== null) ?? null;
  }
  return otherProblem(value);
}

/** What is wrong with a free answer, `{ other: text }`, or `shape` when it is not one. */
function otherProblem(value: unknown): string | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || typeof value['other'] !== 'string') {
    return 'shape';
  }
  const other = value['other'].trim();
  if (other === '') {
    return 'emptyOther';
  }
  return other.length > QUESTION_LIMITS.other ? 'otherTooLong' : null;
}

function labelProblem(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim() === '') {
    return 'emptyLabel';
  }
  return value.length > QUESTION_LIMITS.label ? 'labelTooLong' : null;
}
