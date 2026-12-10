import { DomainError } from '@domain/shared';

/** Which rule an answer broke. */
export type DecisionAnswerRule =
  | 'unknownQuestion'
  | 'repeatedQuestion'
  | 'unanswered'
  | 'unknownOption'
  | 'repeatedOption'
  | 'singleChoice'
  | 'emptyChoice'
  | 'confirmChoice'
  | 'textRequired'
  | 'textBlank'
  | 'textTooLong'
  | 'textNotAsked'
  | 'otherNotAllowed'
  | 'otherBlank'
  | 'otherTooLong'
  | 'listChoice'
  | 'itemsRequired'
  | 'itemsNotAsked'
  | 'itemsCount'
  | 'itemBlank'
  | 'itemTooLong';

/** One broken rule, and the question it was broken on. */
export interface DecisionAnswerProblem {
  readonly rule: DecisionAnswerRule;
  readonly questionId: string;
}

/**
 * An answer that does not fit the questions of the decision — `422`, and the decision stays open
 * for the person to answer again (B-04).
 *
 * `details` says which rule and which question, **never** what was typed: a text is whatever the
 * person wrote, and an error envelope is logged.
 */
export class DecisionAnswerInvalidError extends DomainError {
  readonly code = 'DECISION_ANSWER_INVALID';
  readonly messageKey = 'decision.error.answerInvalid';
  readonly details: readonly { readonly field: string; readonly rule: string }[];

  constructor(readonly problems: readonly DecisionAnswerProblem[]) {
    super(
      `decision answer refused: ${problems.map((problem) => `${problem.rule}@${problem.questionId}`).join(', ')}`,
    );
    this.details = problems.map((problem) => ({
      field: `answers.${problem.questionId}`,
      rule: problem.rule,
    }));
  }
}
