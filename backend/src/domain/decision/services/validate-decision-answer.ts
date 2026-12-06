import { DecisionAnswerInvalidError } from '../errors/decision-answer-invalid.error';
import type {
  DecisionAnswerProblem,
  DecisionAnswerRule,
} from '../errors/decision-answer-invalid.error';
import { CONFIRM_ANSWERS, DECISION_BOUNDS } from '../value-objects/decision-question.value-object';
import type {
  DecisionAnswer,
  DecisionQuestion,
} from '../value-objects/decision-question.value-object';

/**
 * Checks answers against the questions of the decision, in the mould of the `validateAnswers` of
 * plan 24, and returns them in the order of the questions (B-04).
 *
 * Every question answered, once; every option one of the question's; a single choice one choice;
 * a `confirm` `yes` or `no`; a text where one is asked, and only there — not blank after `trim`,
 * at most 20 000 (D-23); a free answer only where one is accepted.
 *
 * @throws {DecisionAnswerInvalidError} with every problem found, never the text typed
 */
export function validateDecisionAnswer(
  questions: readonly DecisionQuestion[],
  answers: readonly DecisionAnswer[],
): readonly DecisionAnswer[] {
  const problems: DecisionAnswerProblem[] = [];
  const known = new Set(questions.map((question) => question.id));
  const seen = new Set<string>();

  for (const answer of answers) {
    if (!known.has(answer.questionId)) {
      problems.push({ rule: 'unknownQuestion', questionId: answer.questionId });
    } else if (seen.has(answer.questionId)) {
      problems.push({ rule: 'repeatedQuestion', questionId: answer.questionId });
    }
    seen.add(answer.questionId);
  }

  const ordered: DecisionAnswer[] = [];
  for (const question of questions) {
    const answer = answers.find((given) => given.questionId === question.id);
    if (answer === undefined) {
      problems.push({ rule: 'unanswered', questionId: question.id });
      continue;
    }
    problems.push(
      ...problemsOf(question, answer).map((rule) => ({ rule, questionId: question.id })),
    );
    ordered.push(answer);
  }

  if (problems.length > 0) {
    throw new DecisionAnswerInvalidError(problems);
  }

  return ordered;
}

/** What is wrong with one answer to one question. */
function problemsOf(question: DecisionQuestion, answer: DecisionAnswer): DecisionAnswerRule[] {
  switch (question.kind) {
    case 'confirm':
      return confirmProblems(answer);
    case 'text':
      return textQuestionProblems(answer);
    default:
      return [
        ...choiceProblems(question, answer),
        ...choiceTextProblems(question, answer),
        ...otherProblems(question, answer),
      ];
  }
}

function confirmProblems(answer: DecisionAnswer): DecisionAnswerRule[] {
  const [choice, ...rest] = answer.selected;
  const fits =
    choice !== undefined &&
    rest.length === 0 &&
    (CONFIRM_ANSWERS as readonly string[]).includes(choice);

  return [
    ...(fits ? [] : (['confirmChoice'] as const)),
    ...(answer.text === null ? [] : (['textNotAsked'] as const)),
    ...(answer.other === null ? [] : (['otherNotAllowed'] as const)),
  ];
}

function textQuestionProblems(answer: DecisionAnswer): DecisionAnswerRule[] {
  return [
    ...(answer.selected.length === 0 ? [] : (['unknownOption'] as const)),
    ...(answer.other === null ? [] : (['otherNotAllowed'] as const)),
    ...textProblems(answer.text),
  ];
}

/** The options chosen on a `single` or a `multi`. */
function choiceProblems(question: DecisionQuestion, answer: DecisionAnswer): DecisionAnswerRule[] {
  const ids = new Set(question.options.map((option) => option.id));
  const problems: DecisionAnswerRule[] = [];

  if (answer.selected.some((id) => !ids.has(id))) {
    problems.push('unknownOption');
  }
  if (new Set(answer.selected).size !== answer.selected.length) {
    problems.push('repeatedOption');
  }
  if (answer.selected.length === 0 && answer.other === null) {
    problems.push('emptyChoice');
  }
  if (question.kind === 'single' && answer.selected.length + (answer.other === null ? 0 : 1) > 1) {
    problems.push('singleChoice');
  }

  return problems;
}

/** The text of a chosen option that needs one — and no text where none is asked. */
function choiceTextProblems(
  question: DecisionQuestion,
  answer: DecisionAnswer,
): DecisionAnswerRule[] {
  const needsText = question.options.some(
    (option) => option.needsText && answer.selected.includes(option.id),
  );

  if (!needsText) {
    return answer.text === null ? [] : ['textNotAsked'];
  }

  return textProblems(answer.text);
}

function otherProblems(question: DecisionQuestion, answer: DecisionAnswer): DecisionAnswerRule[] {
  if (answer.other === null) {
    return [];
  }
  if (!question.allowOther) {
    return ['otherNotAllowed'];
  }
  if (answer.other.trim() === '') {
    return ['otherBlank'];
  }

  return answer.other.length > DECISION_BOUNDS.other ? ['otherTooLong'] : [];
}

function textProblems(text: string | null): DecisionAnswerRule[] {
  if (text === null) {
    return ['textRequired'];
  }
  if (text.trim() === '') {
    return ['textBlank'];
  }

  return text.length > DECISION_BOUNDS.text ? ['textTooLong'] : [];
}
