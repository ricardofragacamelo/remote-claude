import type { Decision, DecisionAnswer, DecisionDraft, DecisionQuestion } from '../types/decision';

/** The two answers of a `confirm`, as `selected` carries them. */
export const CONFIRM_OPTIONS = ['yes', 'no'] as const;

/** The two answers of a `list` (plan 34, D-31): run it as edited, or not at all. */
export const LIST_OPTIONS = ['approve', 'reject'] as const;

/** The most items a `list` runs with when the question names no ceiling — the box's own. */
const LIST_MAX = 50;

/** The list of a `list` question as it is now: as edited, else as proposed. */
export function itemsOf(question: DecisionQuestion, draft: DecisionDraft): readonly string[] {
  return draft.items?.[question.id] ?? question.items;
}

/** The list of a question, edited. */
export function withItems(
  draft: DecisionDraft,
  questionId: string,
  items: readonly string[],
): DecisionDraft {
  return { ...draft, items: { ...draft.items, [questionId]: items } };
}

/** Whether a list can be approved as it is: one item at least, none blank, within the ceiling. */
export function isRunnable(question: DecisionQuestion, items: readonly string[]): boolean {
  return (
    items.length > 0 &&
    items.length <= (question.itemsMax ?? LIST_MAX) &&
    items.every((item) => item.trim() !== '')
  );
}

/** The most a text may be (D-23). */
export const DECISION_TEXT_MAX = 20_000;

/** The empty draft: nothing chosen. A prefill is the text an option's field starts with. */
export const EMPTY_DRAFT: DecisionDraft = { selected: {}, text: {}, other: {} };

/** Whether an option of the question asks for a text, and is chosen in the draft. */
export function needsText(question: DecisionQuestion, draft: DecisionDraft): boolean {
  if (question.kind === 'text') {
    return true;
  }
  const selected = draft.selected[question.id] ?? [];

  return question.options.some((option) => option.needsText && selected.includes(option.id));
}

/** The text of a question as the card shows it: what was typed, else the prefill of the choice. */
export function textOf(question: DecisionQuestion, draft: DecisionDraft): string {
  const typed = draft.text[question.id];
  if (typed !== undefined) {
    return typed;
  }
  const selected = draft.selected[question.id] ?? [];

  return question.options.find((option) => selected.includes(option.id))?.prefill ?? '';
}

/** A rejected list needs nothing more; an approved one, a list that can run (S-192). */
function listAnswered(question: DecisionQuestion, draft: DecisionDraft): boolean {
  const [choice] = draft.selected[question.id] ?? [];
  return (
    choice === 'reject' || (choice === 'approve' && isRunnable(question, itemsOf(question, draft)))
  );
}

/** Whether one question is answered enough to send (S-74). */
export function isAnswered(question: DecisionQuestion, draft: DecisionDraft): boolean {
  return question.kind === 'list' ? listAnswered(question, draft) : choiceAnswered(question, draft);
}

/** A choice, a confirm or a text: something chosen or written, and the text it asks for. */
function choiceAnswered(question: DecisionQuestion, draft: DecisionDraft): boolean {
  const selected = draft.selected[question.id] ?? [];
  const other = draft.other[question.id] ?? null;
  const chose = selected.length > 0 || (other !== null && other.trim() !== '');
  const text = textOf(question, draft).trim();
  const textOk = !needsText(question, draft) || (text !== '' && text.length <= DECISION_TEXT_MAX);

  return (question.kind === 'text' || chose) && textOk && question.kind !== null;
}

/** Whether every question is answered — what enables "Answer". */
export function isComplete(decision: Decision, draft: DecisionDraft): boolean {
  return decision.questions.every((question) => isAnswered(question, draft));
}

/** The answers a draft sends, in the order of the questions. */
export function answersOf(decision: Decision, draft: DecisionDraft): readonly DecisionAnswer[] {
  return decision.questions.map((question) => {
    const other = draft.other[question.id] ?? null;

    const selected = question.kind === 'text' ? [] : [...(draft.selected[question.id] ?? [])];
    const approved = question.kind === 'list' && selected[0] === 'approve';

    return {
      questionId: question.id,
      selected,
      text: needsText(question, draft) ? textOf(question, draft) : null,
      other: other === null || other.trim() === '' ? null : other,
      items: approved ? itemsOf(question, draft).map((item) => item.trim()) : null,
    };
  });
}

/** Whether every question carries a recommendation — what the batch takes (D-22). */
export function isFullyRecommended(decision: Decision): boolean {
  return (
    decision.request === null &&
    decision.questions.length > 0 &&
    decision.questions.every((question) => question.recommendation !== null)
  );
}

/** One choice of a single question: replaces; of a multi: toggles. */
export function choose(
  draft: DecisionDraft,
  question: DecisionQuestion,
  optionId: string,
): DecisionDraft {
  const current = draft.selected[question.id] ?? [];
  const next =
    question.kind === 'multi'
      ? current.includes(optionId)
        ? current.filter((id) => id !== optionId)
        : [...current, optionId]
      : [optionId];

  return {
    ...draft,
    selected: { ...draft.selected, [question.id]: next },
    // A single choice and "Other" are one answer (S-14): choosing drops the free one.
    other: question.kind === 'multi' ? draft.other : { ...draft.other, [question.id]: null },
  };
}

/** The text of a question, typed. */
export function typed(draft: DecisionDraft, questionId: string, text: string): DecisionDraft {
  return { ...draft, text: { ...draft.text, [questionId]: text } };
}

/** The free answer of a question; on a single one it replaces the choice. */
export function withOther(
  draft: DecisionDraft,
  question: DecisionQuestion,
  other: string | null,
): DecisionDraft {
  return {
    ...draft,
    other: { ...draft.other, [question.id]: other },
    selected:
      question.kind === 'multi' || other === null || other.trim() === ''
        ? draft.selected
        : { ...draft.selected, [question.id]: [] },
  };
}
