import { fixedAnswersFor, parsePath, valuesAt } from '@domain/workflow';
import { answerRecords } from '@domain/engine';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  WaitFact,
} from '../ports/workflow-action.port';
import type {
  QuestionAnswerCommand,
  QuestionAnswerResult,
  QuestionAnswers,
  RunAnswerer,
} from '../ports/question-answers.port';
import type { StoredRun } from '../ports/workflow-run.repository';
import { textField } from './action-fields';

/** One template that is a single expression — `{{ steps.x.output.answers }}` — and nothing else. */
const SINGLE_EXPRESSION = /^\s*\{\{([^{}]+)\}\}\s*$/;

/** What the run's trigger carries — the request, its interaction, the session (D-12). */
export function triggerDataOf(run: Pick<StoredRun, 'trigger'>): Readonly<Record<string, unknown>> {
  const data = run.trigger['data'];
  return typeof data === 'object' && data !== null
    ? (data as Readonly<Record<string, unknown>>)
    : {};
}

/** The request the run took: the one its trigger carries (D-12). */
export function requestIdOf(run: Pick<StoredRun, 'trigger'>): string {
  const id = triggerDataOf(run)['requestId'];
  return typeof id === 'string' ? id : '';
}

/** Who answers: this workflow, this run, this step. */
export function answererOf(context: ActionContext): RunAnswerer {
  return {
    workflowId: context.run.workflowId ?? '',
    workflowName: context.run.workflowName,
    runId: context.run.id,
    step: context.step.name,
  };
}

/**
 * The value a `from` reads — the output of an earlier step, as it is (S-64): a template of one
 * expression is the value at its path, not its text; anything else is read as JSON, or as the text.
 */
export function valueFrom(context: ActionContext, template: string): unknown {
  const inner = SINGLE_EXPRESSION.exec(template)?.[1];
  const path = inner === undefined ? null : parsePath(inner.trim());
  if (path !== null) {
    return valuesAt(context.scope, path)[0];
  }
  const text = textField(context, 'from') ?? '';
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

/** Answers an earlier step gave as a list of `{ questionId, selected, other }`, as a written map. */
function asWritten(value: unknown): unknown {
  if (!Array.isArray(value)) {
    return value;
  }
  return Object.fromEntries(
    value.map((answer: Readonly<Record<string, unknown>>) => {
      const other = answer['other'];
      return [
        String(answer['questionId']),
        typeof other === 'string' && other !== '' ? { other } : answer['selected'],
      ];
    }),
  );
}

/**
 * A run's decision on a plan, as the permission module takes it: approve or refuse, why, and — once
 * approved — the mode the session goes on in (D-14): `acceptEdits` when the step says so, else `ask`.
 */
export function planCommand(
  context: ActionContext,
  requestId: string,
  decision: 'approve' | 'reject',
  reason: string | null,
): QuestionAnswerCommand {
  return {
    requestId,
    answerer: answererOf(context),
    decision: decision === 'approve' ? 'allow' : 'deny',
    reason,
    thenMode: context.step.fields['thenMode'] === 'acceptEdits' ? 'acceptEdits' : 'ask',
  };
}

/** What a result of answering makes of the step (S-65): done, done by someone else, or failed. */
export function outcomeOfAnswer(
  result: QuestionAnswerResult,
  output: Readonly<Record<string, unknown>>,
): ActionOutcome {
  switch (result) {
    case 'answered':
      return { kind: 'succeeded', output };
    case 'answeredBefore':
      return { kind: 'succeeded', output: { answeredBy: 'person' }, skipped: true };
    default:
      return {
        kind: 'failed',
        error: { kind: 'invalidAnswer', params: { rule: result } },
      };
  }
}

/**
 * Wakes the responder a step handed itself to (plan 35, B-13): only a responder waits — for its turn,
 * or for a place —, a fixed answer never does; without one, the fact is the output, as the executor has it.
 */
function wake(
  responder: ActionHandler | null,
  context: ActionContext,
  fact: WaitFact,
): Promise<ActionOutcome> {
  return responder?.resume === undefined
    ? Promise.resolve({ kind: 'succeeded', output: { ...fact.data } })
    : responder.resume.call(responder, context, fact);
}

/**
 * `question.answer` with a fixed answer, or one an earlier step gave (plan 35, B-11, UC-07): built
 * against the questions actually asked, and given through the permission module — or, when it does
 * not fit, the request goes to the person and the step fails with `invalidAnswer`. Never a partial
 * answer.
 */
export class QuestionAnswerAction implements ActionHandler {
  readonly action = 'question.answer';

  constructor(
    private readonly answers: QuestionAnswers,
    private readonly responder: ActionHandler | null = null,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    if (context.step.fields['responder'] !== undefined && this.responder !== null) {
      return this.responder.start(context);
    }
    const requestId = requestIdOf(context.run);
    const from = context.step.fields['from'];
    const written =
      typeof from === 'string'
        ? asWritten(valueFrom(context, from))
        : context.step.fields['answers'];
    const built = fixedAnswersFor(written, triggerDataOf(context.run)['interaction']);
    if ('problem' in built) {
      await this.answers.handOver(requestId, 'invalidAnswer', null);
      return {
        kind: 'failed',
        error: {
          kind: 'invalidAnswer',
          params: {
            rule: built.problem,
            ...(built.question === null ? {} : { question: built.question }),
          },
        },
      };
    }
    const result = await this.answers.answer({
      requestId,
      answerer: answererOf(context),
      decision: 'allow',
      answers: built.answers,
    });
    return outcomeOfAnswer(result, { answers: answerRecords(built.answers), answeredBy: 'fixed' });
  }

  resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    return wake(this.responder, context, fact);
  }
}

/**
 * `plan.decide` with a fixed decision, or one an earlier step gave (plan 35, B-12): `approve` lets
 * the plan go on in `thenMode` — never Permitir tudo —, `reject` refuses it with the reason, which
 * the agent reads to try again.
 */
export class PlanDecideAction implements ActionHandler {
  readonly action = 'plan.decide';

  constructor(
    private readonly answers: QuestionAnswers,
    private readonly reviewer: ActionHandler | null = null,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    if (context.step.fields['responder'] !== undefined && this.reviewer !== null) {
      return this.reviewer.start(context);
    }
    const requestId = requestIdOf(context.run);
    const decided = this.decisionOf(context);
    if (decided === null) {
      await this.answers.handOver(requestId, 'invalidAnswer', null);
      return { kind: 'failed', error: { kind: 'invalidAnswer', params: { rule: 'shape' } } };
    }
    const result = await this.answers.answer(
      planCommand(context, requestId, decided.decision, decided.reason),
    );
    return outcomeOfAnswer(result, {
      decision: decided.decision,
      ...(decided.reason === null ? {} : { reason: decided.reason }),
      answeredBy: 'fixed',
    });
  }

  resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    return wake(this.reviewer, context, fact);
  }

  /** The decision the step wrote, or the one an earlier step gave — `null` when there is none. */
  private decisionOf(
    context: ActionContext,
  ): { readonly decision: 'approve' | 'reject'; readonly reason: string | null } | null {
    const from = context.step.fields['from'];
    const source: unknown =
      typeof from === 'string'
        ? valueFrom(context, from)
        : { decision: context.step.fields['decision'], reason: textField(context, 'reason') };
    if (typeof source !== 'object' || source === null) {
      return null;
    }
    const record = source as Readonly<Record<string, unknown>>;
    const decision = record['decision'];
    const reason = typeof record['reason'] === 'string' ? record['reason'] : null;
    if (decision !== 'approve' && decision !== 'reject') {
      return null;
    }
    return decision === 'reject' && (reason === null || reason.trim() === '')
      ? null
      : { decision, reason };
  }
}
