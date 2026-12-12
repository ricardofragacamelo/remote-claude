import type { QuestionAnswer } from '@domain/engine';
import { isRecord } from '@domain/shared';

/** One question of the request, as the run's trigger carries it. */
interface AskedQuestion {
  readonly id: string;
  readonly header: string;
  readonly multiSelect: boolean;
  readonly labels: readonly string[];
}

/** Why a fixed answer does not fit the question actually asked (S-61…S-64). */
export type FixedAnswerProblem =
  | 'notAQuestion'
  | 'questionUnknown'
  | 'headerRepeated'
  | 'notAnOption'
  | 'tooManyChoices'
  | 'questionUnanswered'
  | 'shape';

/** What building the answers came to: the answers, by question in the request's order — or why not. */
export type FixedAnswers =
  | { readonly answers: readonly QuestionAnswer[] }
  | { readonly problem: FixedAnswerProblem; readonly question: string | null };

/** The questions of [interaction], as the trigger of a run carries the request's. */
function questionsOf(interaction: unknown): readonly AskedQuestion[] | null {
  if (!isRecord(interaction) || interaction['kind'] !== 'question') {
    return null;
  }
  const questions = interaction['questions'];
  if (!Array.isArray(questions) || questions.length === 0) {
    return null;
  }
  return questions.filter(isRecord).map((question) => ({
    id: String(question['id']),
    header: String(question['header']),
    multiSelect: question['multiSelect'] === true,
    labels: (Array.isArray(question['options']) ? question['options'] : [])
      .filter(isRecord)
      .map((option) => String(option['label'])),
  }));
}

/** The question [key] names: by its `header` as shown (D-10), or by its position (`q1`…`q4`). */
function questionNamed(
  questions: readonly AskedQuestion[],
  key: string,
): AskedQuestion | FixedAnswerProblem {
  const byHeader = questions.filter((question) => question.header === key);
  if (byHeader.length > 1) {
    return 'headerRepeated';
  }
  return byHeader[0] ?? questions.find((question) => question.id === key) ?? 'questionUnknown';
}

/** One written answer, checked against its question: labels as shown, or `{ other }` (D-13). */
function answerTo(question: AskedQuestion, value: unknown): QuestionAnswer | FixedAnswerProblem {
  if (isRecord(value)) {
    const other = value['other'];
    return typeof other === 'string' && other.trim() !== ''
      ? { questionId: question.id, selected: [], other: other.trim() }
      : 'shape';
  }
  const labels = typeof value === 'string' ? [value] : Array.isArray(value) ? value : null;
  if (labels === null || labels.some((label) => typeof label !== 'string')) {
    return 'shape';
  }
  return chosenOf(question, labels as readonly string[]);
}

/** The labels chosen on [question] — options as shown, one on a single choice. */
function chosenOf(
  question: AskedQuestion,
  chosen: readonly string[],
): QuestionAnswer | FixedAnswerProblem {
  if (chosen.some((label) => !question.labels.includes(label))) {
    return 'notAnOption';
  }
  if (!question.multiSelect && chosen.length > 1) {
    return 'tooManyChoices';
  }
  return { questionId: question.id, selected: [...chosen], other: null };
}

/**
 * The answers a step wrote — `{ Packages: pnpm }` —, against the questions actually asked (plan 35,
 * B-11): each question named once, by header or position, each label one of its options as shown,
 * one choice on a single one, and every question answered (plan 24, D-04). Never a partial answer:
 * the first thing that does not fit is the problem, and the request goes to the person.
 */
export function fixedAnswersFor(written: unknown, interaction: unknown): FixedAnswers {
  const questions = questionsOf(interaction);
  if (questions === null) {
    return { problem: 'notAQuestion', question: null };
  }
  if (!isRecord(written)) {
    return { problem: 'shape', question: null };
  }
  const answers = new Map<string, QuestionAnswer>();
  for (const [key, value] of Object.entries(written)) {
    const question = questionNamed(questions, key);
    if (typeof question === 'string') {
      return { problem: question, question: key };
    }
    const answer = answerTo(question, value);
    if (typeof answer === 'string') {
      return { problem: answer, question: key };
    }
    answers.set(question.id, answer);
  }
  const missing = questions.find((question) => !answers.has(question.id));
  if (missing !== undefined) {
    return { problem: 'questionUnanswered', question: missing.header };
  }
  return { answers: questions.map((question) => answers.get(question.id) as QuestionAnswer) };
}
