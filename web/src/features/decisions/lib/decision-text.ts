import type { TFunction } from 'i18next';

import type { Decision, DecisionKey, DecisionOption, DecisionQuestion } from '../types/decision';

/**
 * The words of a text the backend may have written as a key (plan 34, D-41): the key translated
 * with its parameters — or [fallback], the text itself, when there is no key or this build does not
 * know it.
 */
export function keyedText(t: TFunction, key: DecisionKey | null, fallback: string): string {
  return key === null ? fallback : t(key.key, { ...key.params, defaultValue: fallback });
}

/** The title of a decision, in the person's words. */
export function titleOf(t: TFunction, decision: Pick<Decision, 'title' | 'titleKey'>): string {
  return keyedText(t, decision.titleKey, decision.title);
}

/** The prompt of a question, in the person's words. */
export function promptOf(t: TFunction, question: DecisionQuestion): string {
  return keyedText(t, question.promptKey, question.prompt);
}

/** The label of an option, in the person's words. */
export function labelOf(t: TFunction, option: DecisionOption): string {
  return option.labelKey === null
    ? option.label
    : t(option.labelKey, { defaultValue: option.label });
}

/** What choosing an option sets in motion, in the person's words — `null` when it says nothing. */
export function consequenceOf(t: TFunction, option: DecisionOption): string | null {
  if (option.consequence === null) {
    return null;
  }
  return option.consequenceKey === null
    ? option.consequence
    : t(option.consequenceKey, { defaultValue: option.consequence });
}
