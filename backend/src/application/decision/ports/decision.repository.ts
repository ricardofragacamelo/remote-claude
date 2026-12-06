import type { UserId } from '@domain/auth';
import type { Decision } from '@domain/decision';

/** What writing a change behind `status = 'open'` came to. */
export interface SettledDecision {
  /** The decision as it is in the database now — this change, or whichever got there first. */
  readonly decision: Decision;
  /** Whether this change was the one written. */
  readonly won: boolean;
}

/** A page of the closed decisions of a person, newest first. */
export interface RecentDecisionPage {
  readonly decisions: readonly Decision[];
  readonly nextCursor: string | null;
}

/**
 * `decisions` (plan 31, B-05). Every write of a change goes through `status = 'open'`: that predicate
 * is what makes "the first answer wins" true between processes too (S-22), and what lets the deadline
 * job and a person race without either overwriting the other (S-67).
 */
export interface DecisionRepository {
  /** Inserts it, or returns the decision already opened under the same `(user, key)` (S-25). */
  open(decision: Decision): Promise<{ readonly decision: Decision; readonly created: boolean }>;

  find(id: string): Promise<Decision | null>;

  /** Every open decision of a person. */
  openOf(userId: UserId): Promise<readonly Decision[]>;

  /** The closed ones, newest first, cut on the cursor of the previous page. */
  recentOf(userId: UserId, cursor: string | null, size: number): Promise<RecentDecisionPage>;

  /** Writes an answer or an end — only over an open decision. */
  settle(next: Decision): Promise<SettledDecision>;

  /** Stamps `seen_at`, only when it is still empty (S-35). */
  markSeen(userId: UserId, id: string, at: Date): Promise<void>;

  /** Open decisions whose deadline is at or before `now`, up to `limit`. */
  dueAt(now: Date, limit: number): Promise<readonly Decision[]>;

  /** Open decisions that block something, nobody has seen, and have reminders left to send. */
  remindable(steps: number, limit: number): Promise<readonly Decision[]>;

  /**
   * Records that reminder step `to` went — only if `from` steps went before and it is still open and
   * unseen. Recorded **before** the push: a job run twice in the same minute sends one (S-64).
   */
  recordReminder(id: string, from: number, to: number): Promise<boolean>;

  /** Removes the closed decisions closed before `cutoff`, except those of an execution (D-12). */
  purgeClosedBefore(cutoff: Date): Promise<number>;
}

export const DECISION_REPOSITORY = Symbol('DecisionRepository');
