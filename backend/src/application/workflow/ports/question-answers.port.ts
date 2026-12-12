import type { QuestionAnswer } from '@domain/engine';

/**
 * The run answering a request, as the run says it — the permission module's own shape, said again
 * here: the workflow reaches `permission` only through this port (plan 32, proposal §8.1).
 */
export interface RunAnswerer {
  readonly workflowId: string;
  readonly workflowName: string;
  readonly runId: string | null;
  readonly step: string | null;
}

/** Why a run gives a request back to the person (plan 35, D-02). */
export type HandOverWhy =
  | 'unsure'
  | 'lowConfidence'
  | 'invalidAnswer'
  | 'invalidOutput'
  | 'timeout'
  | 'failed'
  | 'conflict';

/** What a run would have answered, given with the request it hands back (D-24). */
export interface RunRecommendation {
  readonly answers?: readonly QuestionAnswer[];
  readonly decision?: 'approve' | 'reject';
  readonly why: string | null;
  readonly confidence: 'low' | 'medium' | 'high';
}

/** What answering a request a run took came to (plan 35, B-11). */
export type QuestionAnswerResult =
  /** Settled with this answer. */
  | 'answered'
  /** Somebody answered first — the person, most likely (S-65). */
  | 'answeredBefore'
  /** It did not fit, and the request went back to the person. */
  | 'handedOver'
  /** The request is not this run's to answer any more — handed back, or never taken. */
  | 'notClaimed';

/**
 * Where the request a run took stands: still the run's to answer, settled — by the run or by
 * somebody first —, handed back to the person, or unknown to this process.
 */
export type ClaimState = 'claimed' | 'settled' | 'handedOver' | 'unknown';

/** A run's answer to the question or the plan it took. */
export interface QuestionAnswerCommand {
  readonly requestId: string;
  readonly answerer: RunAnswerer;
  readonly decision: 'allow' | 'deny';
  readonly answers?: readonly QuestionAnswer[];
  readonly reason?: string | null;
  /** A plan approved: the mode the session goes on in (D-14). */
  readonly thenMode?: 'ask' | 'acceptEdits';
  readonly recommendation?: RunRecommendation | null;
}

/**
 * How a run answers the question or the plan it took, and gives it back (plan 35, B-06, B-07) —
 * implemented by an adapter over the permission module's own use cases, which the run never
 * reaches past.
 */
export interface QuestionAnswers {
  answer(command: QuestionAnswerCommand): Promise<QuestionAnswerResult>;
  handOver(
    requestId: string,
    reason: HandOverWhy,
    recommendation: RunRecommendation | null,
  ): Promise<boolean>;
  /** Where the request stands for [answerer] — what a responder looks at before and after it works. */
  state(requestId: string, answerer: RunAnswerer): ClaimState;
  /** How many requests of [sessionIds] the [step] of run [runId] refused — kept, not in memory. */
  refusals(sessionIds: readonly string[], runId: string, step: string): Promise<number>;
}

export const QUESTION_ANSWERS = Symbol('QuestionAnswers');
