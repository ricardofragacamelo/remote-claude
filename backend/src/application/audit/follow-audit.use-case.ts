import type { UserId } from '@domain/auth';
import type { IdGenerator } from '@domain/shared';
import type { AuditFeed, AuditNotice } from './ports/audit-feed';
import type { AuditInvocationReader } from './ports/audit-invocation.reader';
import { encodeHead } from './timeline-cursor';

/** How many lines a follow sends again before it says "reload" instead (plan 14, D-12, S-161). */
export const AUDIT_FOLLOW_REPLAY = 500;

/** Where the notices of one follow go — a socket, in production. */
export interface AuditFollowSink {
  appended(followId: string, notices: readonly AuditNotice[], head: string): void;
  reset(followId: string, reason: 'gap'): void;
}

/** The head of both trails, by `seq`. */
export interface TrailHead {
  readonly entries: number;
  readonly events: number;
}

/** What following the trail needs to know. */
export interface FollowAuditCommand {
  readonly connectionId: string;
  readonly userId: UserId;
  /** Where the client is: the head of the page it read. `null` is "from now on". */
  readonly after: TrailHead | null;
  readonly sink: AuditFollowSink;
}

/** A follow that was accepted and has not started: the ack goes out before `start`. */
export interface AuditFollowing {
  readonly followId: string;
  readonly head: string;
  start(): Promise<void>;
}

interface Subscription {
  readonly followId: string;
  readonly connectionId: string;
  readonly userId: UserId;
  readonly sink: AuditFollowSink;
  head: TrailHead;
  /** While the lines after `after` are sent again, live notices wait here, in order. */
  waiting: AuditNotice[] | null;
}

/**
 * The live trail (plan 14, B-24, D-12): a follow of the caller's own trail on the socket that already
 * exists, outside every session.
 *
 * It announces, it never shows: a notice says a line was written, and the screen reads the lines
 * through the query, which scopes them by the caller and applies the allow-list of a `file.read`. A
 * follow from a head sends again, from the database, whatever was written after it — and only then
 * follows live, so nothing is lost and nothing comes twice (S-161).
 */
export class FollowAuditUseCase {
  private readonly subscriptions = new Map<string, Subscription>();

  constructor(
    private readonly reader: Pick<AuditInvocationReader, 'head' | 'noticesSince'>,
    feed: Pick<AuditFeed, 'subscribe'>,
    private readonly ids: IdGenerator,
  ) {
    feed.subscribe((userId, notice) => {
      this.announce(userId, notice);
    });
  }

  /** How many follows a connection holds — what the ceiling of the handler counts. */
  followedBy(connectionId: string): number {
    return [...this.subscriptions.values()].filter((s) => s.connectionId === connectionId).length;
  }

  get count(): number {
    return this.subscriptions.size;
  }

  async follow(command: FollowAuditCommand): Promise<AuditFollowing> {
    const head = command.after ?? (await this.reader.head(command.userId));
    const subscription: Subscription = {
      followId: this.ids.next(),
      connectionId: command.connectionId,
      userId: command.userId,
      sink: command.sink,
      head,
      waiting: command.after === null ? null : [],
    };
    this.subscriptions.set(subscription.followId, subscription);

    return {
      followId: subscription.followId,
      head: encodeHead(head),
      start: () => this.replay(subscription, command.after),
    };
  }

  /** Whether the follow was the connection's and is gone now. */
  unfollow(connectionId: string, followId: string): boolean {
    const subscription = this.subscriptions.get(followId);
    if (subscription?.connectionId !== connectionId) {
      return false;
    }
    this.subscriptions.delete(followId);
    return true;
  }

  /** Every follow of a connection that closed, released. */
  release(connectionId: string): number {
    let released = 0;
    for (const subscription of [...this.subscriptions.values()]) {
      if (subscription.connectionId === connectionId) {
        this.subscriptions.delete(subscription.followId);
        released += 1;
      }
    }
    return released;
  }

  private async replay(subscription: Subscription, after: TrailHead | null): Promise<void> {
    if (after === null) {
      return;
    }

    const missed = await this.reader.noticesSince(
      subscription.userId,
      after,
      AUDIT_FOLLOW_REPLAY + 1,
    );
    if (missed.length > AUDIT_FOLLOW_REPLAY) {
      subscription.sink.reset(subscription.followId, 'gap');
      this.subscriptions.delete(subscription.followId);
      return;
    }

    const waiting = subscription.waiting ?? [];
    subscription.waiting = null;
    this.send(subscription, [
      ...missed,
      ...waiting.filter((notice) => isAfter(notice, headOf(missed, after))),
    ]);
  }

  private announce(userId: UserId, notice: AuditNotice): void {
    for (const subscription of this.subscriptions.values()) {
      if (subscription.userId.value !== userId.value) {
        continue;
      }
      if (subscription.waiting !== null) {
        subscription.waiting.push(notice);
        continue;
      }
      this.send(subscription, [notice]);
    }
  }

  private send(subscription: Subscription, notices: readonly AuditNotice[]): void {
    const fresh = notices.filter((notice) => isAfter(notice, subscription.head));
    if (fresh.length === 0) {
      return;
    }

    subscription.head = headOf(fresh, subscription.head);
    subscription.sink.appended(subscription.followId, fresh, encodeHead(subscription.head));
  }
}

/** Whether a notice is past a head — the same line twice is sent once. */
function isAfter(notice: AuditNotice, head: TrailHead): boolean {
  return notice.seq > head[notice.source];
}

/** The head after these notices. */
function headOf(notices: readonly AuditNotice[], from: TrailHead): TrailHead {
  return notices.reduce(
    (head, notice) => ({ ...head, [notice.source]: Math.max(head[notice.source], notice.seq) }),
    from,
  );
}
