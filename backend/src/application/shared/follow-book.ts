/** What every follow of a live stream is, whatever it streams. */
export interface Follow {
  readonly followId: string;
  readonly connectionId: string;
}

/**
 * The follows of one live stream on the sockets of this process — the trail's (plan 14), the decision
 * box's (plan 31). In memory, like the sockets they live on: a reconnection follows again.
 *
 * Written once, because the bookkeeping is the same for every stream and it is the part that drifts:
 * a ceiling per connection, an unfollow that only the connection that followed may do, and the
 * release of every follow of a socket that went.
 */
export class FollowBook<F extends Follow> {
  private readonly follows = new Map<string, F>();

  /** How many follows a connection holds — what the ceiling of a handler counts. */
  followedBy(connectionId: string): number {
    return [...this.follows.values()].filter((follow) => follow.connectionId === connectionId)
      .length;
  }

  get count(): number {
    return this.follows.size;
  }

  add(follow: F): void {
    this.follows.set(follow.followId, follow);
  }

  /** Every follow, in the order they were taken. */
  all(): IterableIterator<F> {
    return this.follows.values();
  }

  /** Lets go of one follow, whoever asked. */
  drop(followId: string): void {
    this.follows.delete(followId);
  }

  /** Whether the follow was the connection's and is gone now. */
  unfollow(connectionId: string, followId: string): boolean {
    const follow = this.follows.get(followId);
    if (follow?.connectionId !== connectionId) {
      return false;
    }
    this.follows.delete(followId);
    return true;
  }

  /** Every follow of a connection that closed, released; how many. */
  release(connectionId: string): number {
    let released = 0;
    for (const follow of [...this.follows.values()]) {
      if (follow.connectionId === connectionId) {
        this.follows.delete(follow.followId);
        released += 1;
      }
    }
    return released;
  }
}
