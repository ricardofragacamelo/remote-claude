/** What one connection watches: one run, or every run of its user (`null`). */
interface Watch {
  readonly userId: string;
  readonly runId: string | null;
}

/**
 * The screens watching runs right now (plan 32, B-24, B-30) — what the notice of a run asks before a
 * push: somebody looking at the run has already seen it (S-121). Fed by `workflow.watch` and
 * `workflow.unwatch` and by a connection that closed; in memory, as the connections themselves.
 */
export class WorkflowRunWatchers {
  private readonly byConnection = new Map<string, Watch[]>();

  /** @param runId `null` — every run of [userId] */
  watch(connectionId: string, userId: string, runId: string | null): void {
    const watches = this.byConnection.get(connectionId) ?? [];
    if (!watches.some((watch) => watch.runId === runId)) {
      this.byConnection.set(connectionId, [...watches, { userId, runId }]);
    }
  }

  unwatch(connectionId: string, runId: string | null): void {
    const left = (this.byConnection.get(connectionId) ?? []).filter(
      (watch) => watch.runId !== runId,
    );
    if (left.length === 0) {
      this.byConnection.delete(connectionId);
    } else {
      this.byConnection.set(connectionId, left);
    }
  }

  /** The connection closed: whatever it watched. */
  drop(connectionId: string): void {
    this.byConnection.delete(connectionId);
  }

  /** Whether a screen of [userId] watches [runId] — that run, or all of theirs. */
  isWatching(userId: string, runId: string): boolean {
    return [...this.byConnection.values()].some((watches) =>
      watches.some(
        (watch) => watch.userId === userId && (watch.runId === null || watch.runId === runId),
      ),
    );
  }

  /** How many connections watch something — for the diagnostic. */
  get size(): number {
    return this.byConnection.size;
  }
}
