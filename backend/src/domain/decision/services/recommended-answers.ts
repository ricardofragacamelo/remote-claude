import type {
  DecisionAnswer,
  DecisionOption,
  DecisionQuestion,
  DecisionRecommendation,
} from '../value-objects/decision-question.value-object';

/**
 * The answer a recommendation gives one question, or `null` when it gives none that can be sent.
 *
 * An option that asks for a text takes the recommendation's `text`, else the option's `prefill` —
 * which is what the screen would have started the person with.
 */
export function recommendedAnswer(question: DecisionQuestion): DecisionAnswer | null {
  const recommendation = question.recommendation;
  if (recommendation === null) {
    return null;
  }

  switch (question.kind) {
    case 'single':
    case 'confirm':
      return choiceAnswer(
        question,
        recommendation.option === undefined ? [] : [recommendation.option],
        recommendation,
      );
    case 'multi':
      return choiceAnswer(question, recommendation.options ?? [], recommendation);
    case 'text':
      return textAnswer(question, recommendation);
    case 'list':
      // A list always passes through a person, in every profile (plan 34, D-08).
      return null;
  }
}

/**
 * The answers of a decision **totally recommended** — every question with a recommendation that can
 * be sent (D-22) — or `null`. Only such a decision enters a batch, and only such a decision may open
 * with `onDeadline: recommended`.
 */
export function recommendedAnswers(
  questions: readonly DecisionQuestion[],
): readonly DecisionAnswer[] | null {
  const answers = questions.map(recommendedAnswer);

  return answers.every((answer): answer is DecisionAnswer => answer !== null) && answers.length > 0
    ? answers
    : null;
}

function choiceAnswer(
  question: DecisionQuestion,
  selected: readonly string[],
  recommendation: DecisionRecommendation,
): DecisionAnswer | null {
  if (selected.length === 0) {
    return null;
  }

  const chosen = question.options.filter((option) => selected.includes(option.id));
  const needsText = chosen.some((option) => option.needsText);
  const text = needsText ? textOf(recommendation, chosen) : null;

  if (needsText && text === null) {
    return null;
  }

  return { questionId: question.id, selected: [...selected], text, other: null };
}

function textAnswer(
  question: DecisionQuestion,
  recommendation: DecisionRecommendation,
): DecisionAnswer | null {
  const text = recommendation.text;

  return text === undefined || text.trim() === ''
    ? null
    : { questionId: question.id, selected: [], text, other: null };
}

/** The text a recommended choice that needs one is sent with. */
function textOf(
  recommendation: DecisionRecommendation,
  chosen: readonly DecisionOption[],
): string | null {
  if (recommendation.text !== undefined && recommendation.text.trim() !== '') {
    return recommendation.text;
  }

  const prefill = chosen.find((option) => option.needsText && option.prefill !== null)?.prefill;

  return prefill === undefined || prefill === null || prefill.trim() === '' ? null : prefill;
}
