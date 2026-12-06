/**
 * The four kinds of question a decision asks (plan 31, D-04).
 *
 * `single` — one option; `multi` — one or more; `confirm` — yes or no, with no options; `text` —
 * free text, with no options. A remediation is not a fifth kind: it is a `single` whose options ask
 * for a text (`needsText`, `prefill`) — the same screen.
 */
export const DECISION_QUESTION_KINDS = ['single', 'multi', 'confirm', 'text'] as const;

export type DecisionQuestionKind = (typeof DECISION_QUESTION_KINDS)[number];

/** How sure whoever opened the decision is of a recommendation. */
export const DECISION_CONFIDENCES = ['low', 'medium', 'high'] as const;

export type DecisionConfidence = (typeof DECISION_CONFIDENCES)[number];

/** The two answers a `confirm` takes, as `selected` carries them. */
export const CONFIRM_ANSWERS = ['yes', 'no'] as const;

/**
 * The bounds of a decision, the ones the contract states and the ones only the domain can check.
 *
 * `text` is 20 000 (D-23), not the 2 000 of the free answer of plan 24: a remediation brings a
 * diagnosis pre-filled to edit, and 2 000 would cut it.
 */
export const DECISION_BOUNDS = {
  questions: 4,
  optionsMin: 2,
  optionsMax: 4,
  title: 300,
  context: 20_000,
  prompt: 2_000,
  label: 200,
  text: 20_000,
  other: 2_000,
  evidence: 20,
} as const;

/** One option of a `single` or a `multi`. */
export interface DecisionOption {
  readonly id: string;
  readonly label: string;
  readonly description: string | null;
  /** What choosing it sets in motion, said before anybody chooses. */
  readonly consequence: string | null;
  /** Choosing it asks for a text too — an instruction, a correction. */
  readonly needsText: boolean;
  /** The text the screen starts that answer with. */
  readonly prefill: string | null;
}

/**
 * What whoever opened the decision recommends for one question (D-22): `option` on `single` and
 * `confirm`, `options` on `multi`, `text` on `text`.
 */
export interface DecisionRecommendation {
  readonly option?: string;
  readonly options?: readonly string[];
  readonly text?: string;
  readonly why: string;
  readonly confidence: DecisionConfidence;
}

/** One question of a decision. */
export interface DecisionQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly kind: DecisionQuestionKind;
  readonly options: readonly DecisionOption[];
  /** Whether a free answer ("Other") is accepted besides the options. */
  readonly allowOther: boolean;
  readonly recommendation: DecisionRecommendation | null;
}

/**
 * The answer to one question: the options chosen — `yes`/`no` on a `confirm` —, the text of a
 * `text` question or of an option that needs one, and the free answer.
 */
export interface DecisionAnswer {
  readonly questionId: string;
  readonly selected: readonly string[];
  readonly text: string | null;
  readonly other: string | null;
}

/** What a piece of evidence points at: a session the screen opens, or a `ref` it shows as text. */
export interface DecisionEvidence {
  readonly kind: string;
  readonly ref: string;
}
