import type { UsageTurn } from '@domain/usage';
import type { UsageRepository } from './ports/usage-repository.port';

/**
 * Records what a turn used and cost (plan 16, B-07, B-08).
 *
 * It keeps the writes in flight, by user, so the admission of the next prompt can wait for the one
 * of the turn that just ended (D-21): the `turn.completed` goes out before the write is done —
 * usage never holds the stream back (S-25) — and without the wait a prompt sent right after the
 * turn that crossed a budget would pass it.
 *
 * It rejects when the write fails: the session's adapter is the one that logs it with the `turnId`
 * and lets the session go on.
 */
export class RecordTurnUsageUseCase {
  private readonly inFlight = new Map<string, Set<Promise<unknown>>>();

  constructor(private readonly repository: UsageRepository) {}

  /** @returns whether the turn was written now — `false` for a turn already recorded (S-27) */
  async execute(turn: UsageTurn): Promise<boolean> {
    const writing = this.repository.record(turn);
    const pending = this.pendingOf(turn.userId);
    pending.add(writing);

    try {
      return await writing;
    } finally {
      pending.delete(writing);
      if (pending.size === 0) {
        this.inFlight.delete(turn.userId);
      }
    }
  }

  /** Resolves once every write of [userId] in flight now has settled — whatever its outcome. */
  async settled(userId: string): Promise<void> {
    await Promise.allSettled([...(this.inFlight.get(userId) ?? [])]);
  }

  /** The baseline the last recorded turn of a conversation left, for a resume in place (D-02). */
  baselineOf(
    engine: string,
    conversationId: string,
  ): Promise<Readonly<Record<string, unknown>> | null> {
    return this.repository.latestBaseline(engine, conversationId);
  }

  private pendingOf(userId: string): Set<Promise<unknown>> {
    let pending = this.inFlight.get(userId);

    if (pending === undefined) {
      pending = new Set();
      this.inFlight.set(userId, pending);
    }

    return pending;
  }
}
