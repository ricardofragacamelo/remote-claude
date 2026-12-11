import type { PermissionRequest } from '@/features/permission';

/** Where a decision is (plan 31, B-04). */
export type DecisionStatus = 'open' | 'answered' | 'superseded' | 'cancelled' | 'expired';

/**
 * The kinds of question (D-04), and the list of plan 34 (D-31) — the batches of a planner, to cut,
 * reorder and rename. A kind this build does not know is drawn read-only.
 */
export type DecisionQuestionKind = 'single' | 'multi' | 'confirm' | 'text' | 'list';

/** A text the backend wrote as a key of the catalogue (plan 34, D-41), with its parameters. */
export interface DecisionKey {
  readonly key: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** What waits for a decision — the groups of the box (D-15, D-25). */
export type DecisionBlocks = 'run' | 'item' | 'session';

/** One option of a choice. */
export interface DecisionOption {
  readonly id: string;
  readonly label: string;
  readonly description: string | null;
  /** What choosing it sets in motion. */
  readonly consequence: string | null;
  /** Choosing it asks for a text too. */
  readonly needsText: boolean;
  /** What that text starts as, editable. */
  readonly prefill: string | null;
  /** The label as a key, when the backend wrote it — `label` is the key again. */
  readonly labelKey: string | null;
  /** The consequence as a key, when the backend wrote it (plan 34, B-32). */
  readonly consequenceKey: string | null;
}

/** What whoever opened it recommends for one question (D-22). */
export interface DecisionRecommendation {
  readonly option: string | null;
  readonly options: readonly string[];
  readonly text: string | null;
  readonly why: string;
  readonly confidence: 'low' | 'medium' | 'high';
}

/** One question of a decision. */
export interface DecisionQuestion {
  readonly id: string;
  readonly prompt: string;
  /** The prompt as a key, when the backend wrote it. */
  readonly promptKey: DecisionKey | null;
  /** `null` for a kind this build does not know — shown, never answerable here. */
  readonly kind: DecisionQuestionKind | null;
  readonly options: readonly DecisionOption[];
  readonly allowOther: boolean;
  readonly recommendation: DecisionRecommendation | null;
  /** The list a `list` proposes; empty on every other kind. */
  readonly items: readonly string[];
  /** Why the proposed list cannot run as it is. */
  readonly itemsNotice: 'empty' | 'tooMany' | null;
  /** How many items a `list` may run with; `null` on every other kind. */
  readonly itemsMax: number | null;
}

/**
 * The answer to one question, as a card builds it: the options chosen (`yes`/`no` on a confirm),
 * the free answer when one was written, and the text where one is asked — absent is `null`.
 */
export type DecisionAnswer = {
  readonly questionId: string;
  readonly other: string | null;
  readonly text: string | null;
  readonly selected: readonly string[];
  /** The list approved, as edited, on a `list` answered `approve`. */
  readonly items: readonly string[] | null;
};

/** What backs a question: a session the web opens, or a `ref` shown as text. */
export interface DecisionEvidence {
  readonly kind: string;
  readonly ref: string;
}

/**
 * One decision of the box, as the screen reads it — opened by whoever needed the answer, or a
 * pending request of a session (`request` set), drawn with the session's own card (D-02).
 */
export interface Decision {
  readonly id: string;
  readonly status: DecisionStatus;
  readonly title: string;
  /** The title as a key, when the backend opened the decision (plan 34, D-41). */
  readonly titleKey: DecisionKey | null;
  readonly source: string;
  /** What whoever opened it needs to find it again — a run, a step, a batch. */
  readonly sourceRef: Readonly<Record<string, unknown>> | null;
  readonly blocks: DecisionBlocks | null;
  readonly deadline: string | null;
  readonly context: string | null;
  readonly questions: readonly DecisionQuestion[];
  readonly evidence: readonly DecisionEvidence[];
  readonly answer: readonly DecisionAnswer[];
  readonly answeredBy: 'user' | 'deadline' | null;
  readonly answeredFrom: 'web' | 'mobile' | null;
  readonly answeredAt: string | null;
  readonly closedReason: string | null;
  readonly seenAt: string | null;
  readonly createdAt: string;
  /** The live session of a projected request; `null` on an opened decision. */
  readonly session: string | null;
  /** The request a projected decision is, ready for the session's own card. */
  readonly request: PermissionRequest | null;
}

/** The box: what waits, in the server's order, and how many. */
export interface DecisionBox {
  readonly items: readonly Decision[];
  readonly open: number;
}

/** A page of the closed ones, newest first. */
export interface RecentDecisions {
  readonly items: readonly Decision[];
  readonly nextCursor: string | null;
}

/** What was chosen so far on a card, by question. */
export interface DecisionDraft {
  readonly selected: Readonly<Record<string, readonly string[]>>;
  readonly text: Readonly<Record<string, string>>;
  readonly other: Readonly<Record<string, string | null>>;
  /** The list of a `list` question as edited so far — its proposal until touched. */
  readonly items?: Readonly<Record<string, readonly string[]>>;
}

/** How one decision of a batch ended (D-14). */
export type BatchOutcome =
  | 'answered'
  | 'alreadyAnswered'
  | 'invalid'
  | 'gone'
  | 'notFound'
  | 'notRecommended'
  | 'notAnswerableHere';

/** One decision of a batch, and how it ended. */
export interface BatchResult {
  readonly id: string;
  readonly outcome: BatchOutcome;
  readonly decision: Decision | null;
}
