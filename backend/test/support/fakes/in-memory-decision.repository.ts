import type {
  DecisionRepository,
  RecentDecisionPage,
  SettledDecision,
} from '@application/decision';
import type { UserId } from '@domain/auth';
import { Decision } from '@domain/decision';

/**
 * `decisions` in memory, with the semantics the Postgres one has: the same key returns the same
 * decision, and every change goes through `status = 'open'`.
 */
export class InMemoryDecisionRepository implements DecisionRepository {
  readonly rows = new Map<string, Decision>();

  /** When set, every call fails with it — the path where the database is down. */
  failure: Error | null = null;

  /** Runs before a `settle` writes — a test makes another answer land in between (S-22). */
  beforeSettle: ((id: string) => void) | null = null;

  open(decision: Decision): Promise<{ readonly decision: Decision; readonly created: boolean }> {
    this.fail();
    const state = decision.snapshot();
    const existing = [...this.rows.values()].find(
      (row) =>
        row.userId.equals(state.userId) && row.snapshot().idempotencyKey === state.idempotencyKey,
    );
    if (existing !== undefined) {
      return Promise.resolve({ decision: existing, created: false });
    }
    this.rows.set(decision.id, decision);
    return Promise.resolve({ decision, created: true });
  }

  find(id: string): Promise<Decision | null> {
    this.fail();
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  openOf(userId: UserId): Promise<readonly Decision[]> {
    this.fail();
    return Promise.resolve(
      [...this.rows.values()].filter((row) => row.userId.equals(userId) && row.isOpen),
    );
  }

  recentOf(userId: UserId, cursor: string | null, size: number): Promise<RecentDecisionPage> {
    this.fail();
    const closed = [...this.rows.values()]
      .filter((row) => row.userId.equals(userId) && row.snapshot().closedAt !== null)
      .sort((a, b) => closedAt(b) - closedAt(a) || b.id.localeCompare(a.id));
    const start = cursor === null ? 0 : closed.findIndex((row) => row.id === cursor) + 1;
    const page = closed.slice(start, start + size);

    return Promise.resolve({
      decisions: page,
      nextCursor: closed.length > start + size ? (page.at(-1)?.id ?? null) : null,
    });
  }

  settle(next: Decision): Promise<SettledDecision> {
    this.fail();
    this.beforeSettle?.(next.id);
    const current = this.rows.get(next.id);
    if (current === undefined || !current.isOpen) {
      return Promise.resolve({ decision: current ?? next, won: false });
    }
    this.rows.set(next.id, next);
    return Promise.resolve({ decision: next, won: true });
  }

  markSeen(userId: UserId, id: string, at: Date): Promise<void> {
    this.fail();
    const current = this.rows.get(id);
    if (current?.userId.equals(userId) === true) {
      this.rows.set(id, current.markSeen(at));
    }
    return Promise.resolve();
  }

  dueAt(now: Date, limit: number): Promise<readonly Decision[]> {
    this.fail();
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => {
          const deadline = row.snapshot().deadline;
          return row.isOpen && deadline !== null && deadline.getTime() <= now.getTime();
        })
        .slice(0, limit),
    );
  }

  remindable(steps: number, limit: number): Promise<readonly Decision[]> {
    this.fail();
    return Promise.resolve(
      [...this.rows.values()]
        .filter((row) => {
          const state = row.snapshot();
          return (
            row.isOpen &&
            state.blocks !== null &&
            state.seenAt === null &&
            state.remindersSent < steps
          );
        })
        .slice(0, limit),
    );
  }

  recordReminder(id: string, from: number, to: number): Promise<boolean> {
    this.fail();
    const current = this.rows.get(id);
    const state = current?.snapshot();
    if (
      current === undefined ||
      state === undefined ||
      !current.isOpen ||
      state.remindersSent !== from
    ) {
      return Promise.resolve(false);
    }
    this.rows.set(id, Decision.restore({ ...state, remindersSent: to }));
    return Promise.resolve(true);
  }

  purgeClosedBefore(cutoff: Date): Promise<number> {
    this.fail();
    let removed = 0;
    for (const [id, row] of [...this.rows]) {
      const state = row.snapshot();
      const ofARun = state.sourceRef !== null && 'runId' in state.sourceRef;
      if (state.closedAt !== null && state.closedAt.getTime() < cutoff.getTime() && !ofARun) {
        this.rows.delete(id);
        removed += 1;
      }
    }
    return Promise.resolve(removed);
  }

  /** Puts a decision in as it is — a test arranging the state it starts from. */
  put(decision: Decision): void {
    this.rows.set(decision.id, decision);
  }

  private fail(): void {
    if (this.failure !== null) {
      throw this.failure;
    }
  }
}

function closedAt(decision: Decision): number {
  return decision.snapshot().closedAt?.getTime() ?? 0;
}
