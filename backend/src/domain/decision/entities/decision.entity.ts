import type { UserId } from '@domain/auth';
import { DecisionGoneError } from '../errors/decision-gone.error';
import type { DecisionWinner } from '../errors/decision-already-answered.error';
import { recommendedAnswers } from '../services/recommended-answers';
import { validateDecision } from '../services/validate-decision';
import type { DecisionOpening } from '../value-objects/decision-opening.value-object';
import type {
  DecisionAnswer,
  DecisionQuestion,
} from '../value-objects/decision-question.value-object';
import type {
  DecisionAuthor,
  DecisionChannel,
  DecisionGoneReason,
  DecisionStatus,
} from '../value-objects/decision-status.value-object';

/** Everything a decision is, as the repository keeps it. */
export interface DecisionSnapshot extends DecisionOpening {
  readonly id: string;
  readonly status: DecisionStatus;
  readonly answer: readonly DecisionAnswer[];
  readonly answeredBy: DecisionAuthor | null;
  readonly answeredFrom: DecisionChannel | null;
  readonly answeredByDeviceId: string | null;
  readonly answeredAt: Date | null;
  readonly closedReason: string | null;
  readonly closedAt: Date | null;
  readonly seenAt: Date | null;
  readonly remindersSent: number;
  readonly createdAt: Date;
  /** `imported` when it came with an imported run — history, never in the box (plan 33, D-14). */
  readonly origin?: 'native' | 'imported';
}

/** Who is answering, from where. */
export interface DecisionAnswering {
  readonly author: DecisionAuthor;
  readonly from: DecisionChannel | null;
  readonly deviceId: string | null;
  readonly at: Date;
}

/**
 * One decision of the box (plan 31, B-04): something waiting for the person to decide, opened by
 * whoever needs the answer.
 *
 * Immutable: every change is a new decision, which the repository writes behind `status = 'open'`.
 * The arrows are `open → answered | superseded | cancelled | expired`, and nothing leaves an end — the
 * entity refuses it, and the repository's predicate refuses it again between processes (S-22).
 */
export class Decision {
  private constructor(private readonly state: DecisionSnapshot) {}

  /**
   * A new decision, checked.
   *
   * @throws {import('../errors/decision-invalid.error').DecisionInvalidError} one that cannot be drawn
   */
  static open(id: string, opening: DecisionOpening, now: Date): Decision {
    validateDecision(opening, now);

    return new Decision({
      ...opening,
      id,
      status: 'open',
      answer: [],
      answeredBy: null,
      answeredFrom: null,
      answeredByDeviceId: null,
      answeredAt: null,
      closedReason: null,
      closedAt: null,
      seenAt: null,
      remindersSent: 0,
      createdAt: now,
    });
  }

  /** A decision the repository read back. Trusted: it was checked when it was opened. */
  static restore(snapshot: DecisionSnapshot): Decision {
    return new Decision(snapshot);
  }

  /** Everything it is, for the repository and the screens. */
  snapshot(): DecisionSnapshot {
    return this.state;
  }

  get status(): DecisionStatus {
    return this.state.status;
  }

  /** The ULID it was opened with. */
  get id(): string {
    return this.state.id;
  }

  /** Whose it is — the only person who answers it (D-06). */
  get userId(): UserId {
    return this.state.userId;
  }

  get questions(): readonly DecisionQuestion[] {
    return this.state.questions;
  }

  /** Whether it came with an imported run (plan 33, B-16). */
  get isImported(): boolean {
    return this.state.origin === 'imported';
  }

  get isOpen(): boolean {
    return this.state.status === 'open';
  }

  /** Who answered it, when it was answered — what a second answer is told (D-16). */
  get winner(): DecisionWinner | null {
    const { answeredBy, answeredAt } = this.state;

    return answeredBy === null || answeredAt === null
      ? null
      : {
          answeredBy,
          answeredFrom: this.state.answeredFrom,
          answeredByDeviceId: this.state.answeredByDeviceId,
          answeredAt,
        };
  }

  /**
   * Answered, with answers already checked against the questions.
   *
   * @throws {DecisionGoneError} withdrawn, cancelled or expired
   * @returns the answered decision, or this one unchanged when it was already answered — the first
   *   answer wins, and the caller says who (D-16)
   */
  answer(answers: readonly DecisionAnswer[], answering: DecisionAnswering): Decision {
    this.ensureNotGone();
    if (!this.isOpen) {
      return this;
    }

    return new Decision({
      ...this.state,
      status: 'answered',
      answer: answers,
      answeredBy: answering.author,
      answeredFrom: answering.from,
      answeredByDeviceId: answering.deviceId,
      answeredAt: answering.at,
      closedAt: answering.at,
    });
  }

  /** Withdrawn or dropped by whoever opened it; an end is left as it is (S-30). */
  close(status: 'superseded' | 'cancelled', reason: string | null, at: Date): Decision {
    return this.isOpen
      ? new Decision({ ...this.state, status, closedReason: reason, closedAt: at })
      : this;
  }

  /**
   * The deadline passed (D-09): answered with the recommendations by `deadline`, or `expired`.
   * Before the deadline, or once closed, nothing changes.
   */
  expire(now: Date): Decision {
    const { deadline, onDeadline } = this.state;
    if (!this.isOpen || deadline === null || deadline.getTime() > now.getTime()) {
      return this;
    }

    const recommended = recommendedAnswers(this.state.questions);
    if (onDeadline === 'recommended' && recommended !== null) {
      return this.answer(recommended, { author: 'deadline', from: null, deviceId: null, at: now });
    }

    return new Decision({ ...this.state, status: 'expired', closedAt: now });
  }

  /** Seen by a screen (D-11); the first time is the one kept (S-35). */
  markSeen(at: Date): Decision {
    return this.state.seenAt === null ? new Decision({ ...this.state, seenAt: at }) : this;
  }

  /** @throws {DecisionGoneError} when the decision ended without an answer */
  private ensureNotGone(): void {
    const status = this.state.status;
    if (status !== 'open' && status !== 'answered') {
      throw new DecisionGoneError(this.state.id, status satisfies DecisionGoneReason);
    }
  }
}
