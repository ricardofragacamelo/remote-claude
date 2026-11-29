import type { Clock } from '@domain/shared';
import type { UsageRepository } from './ports/usage-repository.port';

/** How many turns one statement removes — small enough never to hold the writes back (S-61). */
export const PURGE_BATCH = 1_000;

const DAY_MS = 86_400_000;

/**
 * Removes the turns past the retention (plan 16, B-12, D-07): every turn completed more than
 * [retentionDays] ago, in batches, with their models by cascade. A turn exactly on the edge stays
 * (S-60); a second run right after removes nothing (S-62). Budgets, alerts and settings are never
 * touched — the turns of a budget's current period are always far younger than the retention.
 */
export class PurgeUsageUseCase {
  constructor(
    private readonly repository: UsageRepository,
    private readonly clock: Clock,
  ) {}

  /** @returns how many turns were removed */
  async execute(retentionDays: number): Promise<number> {
    const cutoff = new Date(this.clock.now().getTime() - retentionDays * DAY_MS);
    let removed = 0;
    let batch = PURGE_BATCH;

    while (batch === PURGE_BATCH) {
      batch = await this.repository.purgeBefore(cutoff, PURGE_BATCH);
      removed += batch;
    }

    return removed;
  }
}
