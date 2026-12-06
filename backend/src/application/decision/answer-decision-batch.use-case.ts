import {
  DecisionAlreadyAnsweredError,
  DecisionAnswerInvalidError,
  DecisionGoneError,
  DecisionNotAnswerableHereError,
  DecisionNotFoundError,
  DecisionNotOwnedError,
  recommendedAnswers,
  validateDecisionAnswer,
} from '@domain/decision';
import type { AnswerDecisionUseCase, DecisionAnswerer } from './answer-decision.use-case';
import { viewOf } from './decision-view';
import type { DecisionView } from './decision-view';
import type { DecisionRepository } from './ports/decision.repository';

/** The ceiling of a batch (D-14). */
export const DECISION_BATCH_LIMIT = 50;

/** How one decision of a batch ended. */
export type DecisionBatchOutcomeKind =
  | 'answered'
  | 'alreadyAnswered'
  | 'invalid'
  | 'gone'
  | 'notFound'
  | 'notRecommended'
  | 'notAnswerableHere';

/** One decision of a batch, and how it ended. */
export interface DecisionBatchOutcome {
  readonly id: string;
  readonly outcome: DecisionBatchOutcomeKind;
  /** The decision as it is now; `null` when there is none this person may see. */
  readonly decision: DecisionView | null;
}

/**
 * "Accept every recommendation" (B-06, D-14): each decision answered by the recommendation of each of
 * its questions, **each on its own** — all or none would stall a whole round of preflight for one
 * decision another screen answered a second earlier. A decision with a question without a
 * recommendation is left open and intact (`notRecommended`, D-22); a projected request does not enter
 * (`notAnswerableHere`). Ids repeated count once.
 */
export class AnswerDecisionBatchUseCase {
  constructor(
    private readonly answer: AnswerDecisionUseCase,
    private readonly decisions: DecisionRepository,
  ) {}

  async execute(
    ids: readonly string[],
    answerer: DecisionAnswerer,
  ): Promise<readonly DecisionBatchOutcome[]> {
    const outcomes: DecisionBatchOutcome[] = [];

    for (const id of new Set(ids)) {
      outcomes.push(await this.one(id, answerer));
    }

    return outcomes;
  }

  private async one(id: string, answerer: DecisionAnswerer): Promise<DecisionBatchOutcome> {
    try {
      const decision = await this.answer.answerable(id, answerer.userId);
      const recommended = recommendedAnswers(decision.questions);
      if (recommended === null) {
        return { id, outcome: 'notRecommended', decision: viewOf(decision) };
      }

      const answers = validateDecisionAnswer(decision.questions, recommended);
      const view = await this.answer.write(decision, answers, answerer, 'user');
      return { id, outcome: 'answered', decision: view };
    } catch (error) {
      return { id, outcome: outcomeOf(error), decision: await this.current(id, error) };
    }
  }

  /** The decision as it is, for the refusals that leave one to show. */
  private async current(id: string, error: unknown): Promise<DecisionView | null> {
    if (error instanceof DecisionNotFoundError || error instanceof DecisionNotOwnedError) {
      return null;
    }
    if (error instanceof DecisionNotAnswerableHereError) {
      return null;
    }

    const decision = await this.decisions.find(id);
    return decision === null ? null : viewOf(decision);
  }
}

/**
 * The outcome a refusal stands for.
 *
 * @throws whatever is not a refusal of one decision — a database that is down fails the batch
 */
function outcomeOf(error: unknown): DecisionBatchOutcomeKind {
  if (error instanceof DecisionAlreadyAnsweredError) {
    return 'alreadyAnswered';
  }
  if (error instanceof DecisionGoneError) {
    return 'gone';
  }
  if (error instanceof DecisionAnswerInvalidError) {
    return 'invalid';
  }
  if (error instanceof DecisionNotAnswerableHereError) {
    return 'notAnswerableHere';
  }
  if (error instanceof DecisionNotFoundError || error instanceof DecisionNotOwnedError) {
    return 'notFound';
  }

  throw error;
}
