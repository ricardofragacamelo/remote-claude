import { CONFIRM_OPTIONS, LIST_OPTIONS } from './decision-answers';
import type { DecisionQuestion } from '../types/decision';

/** What a key pressed on an option of a card does (D-18). */
export type DecisionShortcut =
  { readonly kind: 'choose'; readonly option: string } | { readonly kind: 'answer' } | null;

/**
 * The shortcut a key is, on an option of `question` — the only place the card listens, so a key
 * pressed anywhere else never answers a decision (D-18): a digit chooses that option, counting from
 * 1; `Enter` answers, once the card is complete.
 */
export function shortcutOf(
  key: string,
  question: DecisionQuestion,
  complete: boolean,
): DecisionShortcut {
  if (key === 'Enter') {
    return complete ? { kind: 'answer' } : null;
  }

  const index = Number(key) - 1;
  const ids =
    question.kind === 'confirm'
      ? [...CONFIRM_OPTIONS]
      : question.kind === 'list'
        ? [...LIST_OPTIONS]
        : question.options.map((option) => option.id);
  const option = /^[1-9]$/.test(key) ? ids[index] : undefined;

  return option === undefined ? null : { kind: 'choose', option };
}
