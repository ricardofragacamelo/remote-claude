import { DecisionInvalidError } from '../errors/decision-invalid.error';
import type { DecisionOpeningProblem } from '../errors/decision-invalid.error';
import type { DecisionOpening } from '../value-objects/decision-opening.value-object';
import { CONFIRM_ANSWERS, DECISION_BOUNDS } from '../value-objects/decision-question.value-object';
import type {
  DecisionQuestion,
  DecisionRecommendation,
} from '../value-objects/decision-question.value-object';
import { recommendedAnswer, recommendedAnswers } from './recommended-answers';

/** Where a problem of the decision as a whole is said to be. */
const WHOLE = 'decision';

/**
 * Refuses a decision that cannot be drawn (B-04): no question or more than four, a choice with fewer
 * than two or more than four options, a recommendation that names nothing or does not fit its
 * question, `onDeadline: recommended` on a decision that is not totally recommended (D-22), a
 * deadline already past.
 *
 * @throws {DecisionInvalidError} every problem found — a bug of whoever opened it, never a client's
 */
export function validateDecision(opening: DecisionOpening, now: Date): void {
  const problems: DecisionOpeningProblem[] = [
    ...headerProblems(opening),
    ...questionsProblems(opening.questions),
    ...deadlineProblems(opening, now),
  ];

  if (problems.length > 0) {
    throw new DecisionInvalidError(problems);
  }
}

function headerProblems(opening: DecisionOpening): DecisionOpeningProblem[] {
  const problems: DecisionOpeningProblem[] = [];
  const at = WHOLE;

  if (opening.idempotencyKey.trim() === '') {
    problems.push({ rule: 'idempotencyKeyBlank', at });
  }
  if (opening.title.trim() === '') {
    problems.push({ rule: 'titleBlank', at });
  } else if (opening.title.length > DECISION_BOUNDS.title) {
    problems.push({ rule: 'titleTooLong', at });
  }
  if (opening.context !== null && opening.context.length > DECISION_BOUNDS.context) {
    problems.push({ rule: 'contextTooLong', at });
  }
  if (opening.evidence.length > DECISION_BOUNDS.evidence) {
    problems.push({ rule: 'evidenceCount', at });
  }
  if (opening.blocks === 'session') {
    problems.push({ rule: 'blocksSession', at });
  }

  return problems;
}

function questionsProblems(questions: readonly DecisionQuestion[]): DecisionOpeningProblem[] {
  if (questions.length === 0 || questions.length > DECISION_BOUNDS.questions) {
    return [{ rule: 'questionCount', at: WHOLE }];
  }

  const problems: DecisionOpeningProblem[] = [];
  const ids = new Set<string>();
  for (const question of questions) {
    if (ids.has(question.id)) {
      problems.push({ rule: 'questionRepeated', at: question.id });
    }
    ids.add(question.id);
    problems.push(...questionProblems(question));
  }

  return problems;
}

function questionProblems(question: DecisionQuestion): DecisionOpeningProblem[] {
  const at = question.id === '' ? WHOLE : question.id;
  const problems: DecisionOpeningProblem[] = [];

  if (question.id.trim() === '') {
    problems.push({ rule: 'questionIdBlank', at });
  }
  if (question.prompt.trim() === '') {
    problems.push({ rule: 'promptBlank', at });
  }
  problems.push(...optionsProblems(question).map((rule) => ({ rule, at })));
  problems.push(...listProblems(question).map((rule) => ({ rule, at })));
  problems.push(...recommendationProblems(question).map((rule) => ({ rule, at })));

  return problems;
}

type Rule = DecisionOpeningProblem['rule'];

function optionsProblems(question: DecisionQuestion): Rule[] {
  const choice = question.kind === 'single' || question.kind === 'multi';
  if (!choice) {
    return question.options.length === 0 ? [] : ['optionsNotAsked'];
  }

  const count = question.options.length;
  const problems: Rule[] = [];
  if (count < DECISION_BOUNDS.optionsMin || count > DECISION_BOUNDS.optionsMax) {
    problems.push('optionCount');
  }
  if (question.options.some((option) => option.id.trim() === '')) {
    problems.push('optionIdBlank');
  }
  if (new Set(question.options.map((option) => option.id)).size !== count) {
    problems.push('optionRepeated');
  }
  if (question.options.some((option) => option.label.trim() === '')) {
    problems.push('labelBlank');
  }

  return problems;
}

/**
 * A `list` proposes at most as many items as it may run (an empty one is said with `itemsNotice`,
 * S-36); no other kind proposes any.
 */
function listProblems(question: DecisionQuestion): Rule[] {
  if (question.kind !== 'list') {
    return question.items === undefined ? [] : ['itemsNotAsked'];
  }
  return (question.items?.length ?? 0) > DECISION_BOUNDS.listItems ? ['itemsCount'] : [];
}

/** A recommendation names options the question has, in the shape of its kind, and can be sent. */
function recommendationProblems(question: DecisionQuestion): Rule[] {
  const recommendation = question.recommendation;
  if (recommendation === null) {
    return [];
  }

  const named = namedOptions(question, recommendation);
  const ids = question.options.map((option) => option.id);
  if (
    question.kind !== 'confirm' &&
    question.kind !== 'text' &&
    named.some((id) => !ids.includes(id))
  ) {
    return ['recommendationUnknownOption'];
  }

  return !fitsKind(question, recommendation) || recommendedAnswer(question) === null
    ? ['recommendationNotFit']
    : [];
}

/** The option ids a recommendation names, whatever field it used. */
function namedOptions(
  question: DecisionQuestion,
  recommendation: DecisionRecommendation,
): string[] {
  return question.kind === 'multi'
    ? [...(recommendation.options ?? [])]
    : recommendation.option === undefined
      ? []
      : [recommendation.option];
}

/** The field a recommendation uses is the one of its question's kind. */
function fitsKind(question: DecisionQuestion, recommendation: DecisionRecommendation): boolean {
  switch (question.kind) {
    case 'confirm':
      return (CONFIRM_ANSWERS as readonly string[]).includes(recommendation.option ?? '');
    case 'text':
      return (recommendation.text?.length ?? 0) <= DECISION_BOUNDS.text;
    case 'single':
      return recommendation.options === undefined;
    case 'multi':
      return recommendation.option === undefined;
    case 'list':
      // A list always passes through a person (D-08): nothing recommends an answer to it.
      return false;
  }
}

function deadlineProblems(opening: DecisionOpening, now: Date): DecisionOpeningProblem[] {
  const problems: DecisionOpeningProblem[] = [];
  const at = WHOLE;

  if (opening.deadline === null) {
    return opening.onDeadline === null ? [] : [{ rule: 'onDeadlineWithoutDeadline', at }];
  }
  if (opening.deadline.getTime() <= now.getTime()) {
    problems.push({ rule: 'deadlinePast', at });
  }
  if (opening.onDeadline === null) {
    problems.push({ rule: 'deadlineWithoutOnDeadline', at });
  }
  if (opening.onDeadline === 'recommended' && recommendedAnswers(opening.questions) === null) {
    problems.push({ rule: 'notFullyRecommended', at });
  }

  return problems;
}
