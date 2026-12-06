/**
 * Where a decision is (plan 31, B-04): `open`, and four ends nothing leaves.
 *
 * `answered` — by a person or by its deadline with the recommendations; `superseded` — withdrawn by
 * whoever opened it (an execution stopped); `cancelled` — dropped by whoever opened it (an item
 * skipped); `expired` — its deadline passed with `onDeadline: stop`.
 */
export const DECISION_STATUSES = [
  'open',
  'answered',
  'superseded',
  'cancelled',
  'expired',
] as const;

export type DecisionStatus = (typeof DECISION_STATUSES)[number];

/** The ends that are not an answer — what a late answer is told: `410` with the reason. */
export type DecisionGoneReason = Exclude<DecisionStatus, 'open' | 'answered'>;

/** What waits for it — the order of the box (D-15, D-25). `session` is a projected request's. */
export const DECISION_BLOCKS = ['run', 'item', 'session'] as const;

export type DecisionBlocks = (typeof DECISION_BLOCKS)[number];

/** What the deadline does (D-09). */
export const DECISION_ON_DEADLINE = ['recommended', 'stop'] as const;

export type DecisionOnDeadline = (typeof DECISION_ON_DEADLINE)[number];

/** Who answered: a person, or the deadline with the recommendations. */
export type DecisionAuthor = 'user' | 'deadline';

/** Where a person answered from. A browser is `web`; the app is `mobile`. */
export type DecisionChannel = 'web' | 'mobile';
