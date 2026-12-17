import { WorkflowBuilderOutputInvalidError } from '@domain/workflow';
import type { TurnFailure } from './builder-conversations';

/** How the turn of the assistant's session ended — what the fact `session.turnCompleted` says. */
export interface BuilderTurnEnd {
  readonly sessionId: string;
  readonly outcome: string;
  readonly structured: Readonly<Record<string, unknown>> | null;
  readonly outputInvalid: boolean;
}

/** What the assistant answered: what it says, what it proposes, and — of a review — what it found. */
export interface BuilderAnswer {
  readonly reply: string;
  readonly yaml: string | null;
  /** As it came: read only in a review (plan 41, B-05). */
  readonly findings: unknown;
}

/** What a turn that did not complete says, by its canonical outcome (S-60, D-24). */
const OUTCOME_KEYS: Readonly<Record<string, string>> = {
  limitReached: 'workflow.builder.limitReached',
  budgetExceeded: 'workflow.builder.budgetExceeded',
  cancelled: 'workflow.builder.cancelled',
};

function outcomeFailure(outcome: string): TurnFailure {
  const messageKey = OUTCOME_KEYS[outcome] ?? 'workflow.builder.failed';
  return { code: 'AGENT_UNAVAILABLE', messageKey, params: {} };
}

const OUTPUT_INVALID = new WorkflowBuilderOutputInvalidError();

/** The answer of a turn, when it has the shape of the schema (D-09). */
function answerOf(end: BuilderTurnEnd): BuilderAnswer | null {
  const structured = end.structured;
  if (end.outputInvalid || structured === null || typeof structured['reply'] !== 'string') {
    return null;
  }
  const yaml = structured['yaml'];
  if (yaml !== null && typeof yaml !== 'string') {
    return null;
  }
  return { reply: structured['reply'], yaml, findings: structured['findings'] };
}

/**
 * What a turn's end is (S-40, S-60): an answer, or why it is not one — the engine stopped, or the
 * output has not the shape. An output the engine gave up shaping ends the turn `failed` too: then the
 * output is the reason.
 */
export function readTurn(
  end: BuilderTurnEnd,
):
  | { readonly kind: 'failed'; readonly failure: TurnFailure }
  | { readonly kind: 'answered'; readonly answer: BuilderAnswer } {
  if (end.outcome !== 'completed' && !end.outputInvalid) {
    return { kind: 'failed', failure: outcomeFailure(end.outcome) };
  }
  const answer = answerOf(end);
  return answer === null
    ? {
        kind: 'failed',
        failure: { code: OUTPUT_INVALID.code, messageKey: OUTPUT_INVALID.messageKey, params: {} },
      }
    : { kind: 'answered', answer };
}

/** Why a prompt did not go, from what the session refused with (S-60). */
export function refusalOf(error: unknown): TurnFailure {
  const coded = error as { code?: unknown; messageKey?: unknown; params?: unknown };
  return {
    code: typeof coded.code === 'string' ? coded.code : 'AGENT_UNAVAILABLE',
    messageKey: typeof coded.messageKey === 'string' ? coded.messageKey : 'workflow.builder.failed',
    params:
      typeof coded.params === 'object' && coded.params !== null
        ? (coded.params as Record<string, unknown>)
        : {},
  };
}
