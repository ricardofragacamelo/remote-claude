import type { UserId } from '@domain/auth';
import type { IdGenerator } from '@domain/shared';
import { FollowBook } from '@application/shared';
import type { DecisionView } from './decision-view';

/** What a follow of the box is told. */
export type DecisionChange = 'opened' | 'answered' | 'superseded';

/** Where the events of one follow go — a socket, in production. */
export interface DecisionFollowSink {
  send(followId: string, change: DecisionChange, decision: DecisionView): void;
}

interface Subscription {
  readonly followId: string;
  readonly connectionId: string;
  readonly userId: UserId;
  readonly sink: DecisionFollowSink;
}

/**
 * The live box (B-09, D-03): a follow of the caller's own decisions on the socket that already exists,
 * outside every session — the protocol has no fan-out by user, only by session and by subscription.
 * There is no replay: what happened before is read from the routes, and a reconnection reads and
 * follows again. Following the box is **not** watching a session: it never silences a push (D-26).
 */
export class FollowDecisionsUseCase {
  private readonly book = new FollowBook<Subscription>();

  constructor(private readonly ids: IdGenerator) {}

  /** How many follows a connection holds — what the ceiling of the handler counts. */
  followedBy(connectionId: string): number {
    return this.book.followedBy(connectionId);
  }

  get count(): number {
    return this.book.count;
  }

  follow(connectionId: string, userId: UserId, sink: DecisionFollowSink): string {
    const followId = this.ids.next();
    this.book.add({ followId, connectionId, userId, sink });

    return followId;
  }

  /** Whether the follow was the connection's and is gone now. */
  unfollow(connectionId: string, followId: string): boolean {
    return this.book.unfollow(connectionId, followId);
  }

  /** Every follow of a connection that closed, released. */
  release(connectionId: string): number {
    return this.book.release(connectionId);
  }

  /** Tells every follow of the decision's owner — and nobody else (S-52). */
  announce(change: DecisionChange, decision: DecisionView): number {
    let told = 0;
    for (const subscription of this.book.all()) {
      if (subscription.userId.value === decision.userId) {
        subscription.sink.send(subscription.followId, change, decision);
        told += 1;
      }
    }
    return told;
  }
}
