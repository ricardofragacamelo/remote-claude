/** Public surface of the `decision` domain (plan 31). */
export { Decision } from './entities/decision.entity';
export type { DecisionAnswering, DecisionSnapshot } from './entities/decision.entity';
export type { DecisionOpening } from './value-objects/decision-opening.value-object';
export {
  CONFIRM_ANSWERS,
  LIST_ANSWERS,
  DECISION_BOUNDS,
  DECISION_CONFIDENCES,
  DECISION_QUESTION_KINDS,
} from './value-objects/decision-question.value-object';
export type {
  DecisionAnswer,
  DecisionConfidence,
  DecisionEvidence,
  DecisionOption,
  DecisionQuestion,
  DecisionQuestionKind,
  DecisionRecommendation,
  ListNotice,
} from './value-objects/decision-question.value-object';
export {
  DECISION_BLOCKS,
  DECISION_ON_DEADLINE,
  DECISION_STATUSES,
} from './value-objects/decision-status.value-object';
export type {
  DecisionAuthor,
  DecisionBlocks,
  DecisionChannel,
  DecisionGoneReason,
  DecisionOnDeadline,
  DecisionStatus,
} from './value-objects/decision-status.value-object';
export { validateDecision } from './services/validate-decision';
export { validateDecisionAnswer } from './services/validate-decision-answer';
export { recommendedAnswer, recommendedAnswers } from './services/recommended-answers';
export { compareOpenDecisions, groupOf } from './services/decision-order';
export type { Orderable } from './services/decision-order';
export { DecisionInvalidError } from './errors/decision-invalid.error';
export type { DecisionOpeningProblem, DecisionOpeningRule } from './errors/decision-invalid.error';
export { DecisionAnswerInvalidError } from './errors/decision-answer-invalid.error';
export type {
  DecisionAnswerProblem,
  DecisionAnswerRule,
} from './errors/decision-answer-invalid.error';
export { DecisionAlreadyAnsweredError } from './errors/decision-already-answered.error';
export type { DecisionWinner } from './errors/decision-already-answered.error';
export { DecisionGoneError } from './errors/decision-gone.error';
export {
  DecisionNotAnswerableHereError,
  PROJECTED_ANSWER_ROUTE,
} from './errors/decision-not-answerable-here.error';
export { DecisionNotFoundError } from './errors/decision-not-found.error';
export { DecisionNotOwnedError } from './errors/decision-not-owned.error';
export { DecisionOfImportedRunError } from './errors/decision-of-imported-run.error';
