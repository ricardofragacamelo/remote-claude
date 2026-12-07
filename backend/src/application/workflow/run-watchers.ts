/** One watch of one connection: one run, or every run of its user (`runId` `null`). */
export interface RunWatch {
  readonly connectionId: string;
  readonly watchId: string;
  readonly userId: string;
  readonly runId: string | null;
}

/**
 * The screens watching runs right now (plan 32, B-24, B-30): who hears the changes of a run live, and
 * what the notice of a run asks before a push — somebody looking at the run has already seen it
 * (S-121). Fed by `workflow.watch` and `workflow.unwatch` and by a connection that closed; in memory,
 * as the connections themselves.
 */
export class WorkflowRunWatchers {
  private readonly byConnection = new Map<string, RunWatch[]>();

  /** @param runId `null` — every run of [userId] */
  watch(connectionId: string, watchId: string, userId: string, runId: string | null): void {
    const watches = this.byConnection.get(connectionId) ?? [];
    this.byConnection.set(connectionId, [...watches, { connectionId, watchId, userId, runId }]);
  }

  /** @returns whether the watch was the connection's and is gone now — a second time is `false` */
  unwatch(connectionId: string, watchId: string): boolean {
    const watches = this.byConnection.get(connectionId) ?? [];
    const left = watches.filter((watch) => watch.watchId !== watchId);
    if (left.length === 0) {
      this.byConnection.delete(connectionId);
    } else {
      this.byConnection.set(connectionId, left);
    }
    return left.length < watches.length;
  }

  /** The connection closed: whatever it watched — how many watches went. */
  drop(connectionId: string): number {
    const count = this.byConnection.get(connectionId)?.length ?? 0;
    this.byConnection.delete(connectionId);
    return count;
  }

  /** The watches that hear [runId] of [userId]: on it, or on every run of theirs. */
  watchesOf(userId: string, runId: string): readonly RunWatch[] {
    return [...this.byConnection.values()].flatMap((watches) =>
      watches.filter(
        (watch) => watch.userId === userId && (watch.runId === null || watch.runId === runId),
      ),
    );
  }

  /** The watches of every run of [userId] — what hears a change of a workflow of theirs. */
  everyRunOf(userId: string): readonly RunWatch[] {
    return [...this.byConnection.values()].flatMap((watches) =>
      watches.filter((watch) => watch.userId === userId && watch.runId === null),
    );
  }

  /** Whether a screen of [userId] watches [runId] — that run, or all of theirs. */
  isWatching(userId: string, runId: string): boolean {
    return this.watchesOf(userId, runId).length > 0;
  }

  /** How many watches [connectionId] holds. */
  countOf(connectionId: string): number {
    return this.byConnection.get(connectionId)?.length ?? 0;
  }

  /** How many connections watch something — for the diagnostic. */
  get size(): number {
    return this.byConnection.size;
  }
}
