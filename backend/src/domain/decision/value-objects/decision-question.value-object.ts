/**
 * The kinds of question a decision asks (plan 31, D-04; plan 34, D-31).
 *
 * `single` — one option; `multi` — one or more; `confirm` — yes or no, with no options; `text` —
 * free text, with no options; `list` — a list of texts to approve as it is or edited, or to reject
 * (the batches a planner proposes, plan 34). A remediation is not a kind: it is a `single` whose
 * options ask for a text (`needsText`, `prefill`) — the same screen.
 */
export const DECISION_QUESTION_KINDS = ['single', 'multi', 'confirm', 'text', 'list'] as const;

export type DecisionQuestionKind = (typeof DECISION_QUESTION_KINDS)[number];

/** How sure whoever opened the decision is of a recommendation. */
export const DECISION_CONFIDENCES = ['low', 'medium', 'high'] as const;

export type DecisionConfidence = (typeof DECISION_CONFIDENCES)[number];

/** The two answers a `confirm` takes, as `selected` carries them. */
export const CONFIRM_ANSWERS = ['yes', 'no'] as const;

/** The two answers a `list` takes: run the list — as edited — or not at all (plan 34, B-08). */
export const LIST_ANSWERS = ['approve', 'reject'] as const;

/** Why a proposed list cannot run as it is (S-36): it is empty, or longer than the ceiling. */
export type ListNotice = 'empty' | 'tooMany';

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
  /** The items of a `list` (plan 34): as many as a loop runs, each a label. */
  listItems: 50,
  listItem: 2_000,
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
  /** The key of the label, when the backend wrote the option (plan 34, D-41). */
  readonly labelKey?: string;
  /** The key of the consequence, when the backend wrote the option (plan 34, B-32). */
  readonly consequenceKey?: string;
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
  /** The key of the prompt, when the backend wrote the question (plan 34, D-41), and its parameters. */
  readonly promptKey?: string;
  readonly promptParams?: Readonly<Record<string, string>>;
  readonly kind: DecisionQuestionKind;
  readonly options: readonly DecisionOption[];
  /** Whether a free answer ("Other") is accepted besides the options. */
  readonly allowOther: boolean;
  readonly recommendation: DecisionRecommendation | null;
  /** The list a `list` proposes — absent on every other kind. */
  readonly items?: readonly string[];
  /** Why the proposed list cannot run as it is — only on a `list`. */
  readonly itemsNotice?: ListNotice;
  /** How many items the list may run with — only on a `list`. */
  readonly itemsMax?: number;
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
  /** The list approved, as edited — on a `list` answered `approve`, and only there. */
  readonly items?: readonly string[];
}

/** What a piece of evidence points at: a session the screen opens, or a `ref` it shows as text. */
export interface DecisionEvidence {
  readonly kind: string;
  readonly ref: string;
}
