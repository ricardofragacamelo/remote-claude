import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import type { RateLimitStore } from '@application/engines/claude';
import type { RateLimitStatus, RateLimitWindow } from '@domain/engines/claude';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { claudeRateLimits } from '@infra/database/schema';
import { runLogged } from '../../persistence/query-logging';

const STATUSES: readonly RateLimitStatus[] = ['allowed', 'allowedWarning', 'rejected'];

type RateLimitRow = typeof claudeRateLimits.$inferSelect;

function windowOf(row: RateLimitRow): RateLimitWindow {
  return {
    kind: row.kind,
    status: STATUSES.includes(row.status as RateLimitStatus)
      ? (row.status as RateLimitStatus)
      : 'allowed',
    utilizationPercent: row.utilizationPercent,
    resetsAt: row.resetsAt,
    observedAt: row.observedAt,
    ...(row.displayName === null ? {} : { displayName: row.displayName }),
  };
}

/**
 * The latest reading of each rate-limit window, kept across restarts in `claude_rate_limits`
 * (plan 16, B-11, D-09) — read from memory, written through to the database.
 *
 * A reading older than the one kept never replaces it, in memory or in the table (S-56), and the
 * same reading twice changes nothing (S-57). A write that fails is a `warn` and nothing more: the
 * reading stays in memory and the session that saw it goes on — there is no code to give anybody
 * (the `err` dimension of the matrix).
 */
@Injectable()
export class PersistentRateLimitStore implements RateLimitStore, OnApplicationBootstrap {
  private readonly windows = new Map<string, RateLimitWindow>();

  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  /** Loads what the last run kept, before the first screen asks. Never rejects. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      const rows = await runLogged(
        this.context.logger,
        'claude.rateLimits.load',
        this.context.db.select().from(claudeRateLimits),
      );
      for (const row of rows) {
        this.keep(windowOf(row));
      }
    } catch (error) {
      this.context.logger.warn(
        { op: 'claude.rateLimits.load', layer: 'adapter', engine: 'claude', err: error },
        'the rate limits kept by the last run could not be read; they reappear with the next reading',
      );
    }
  }

  observe(window: RateLimitWindow): void {
    if (this.keep(window)) {
      void this.persist(window);
    }
  }

  current(): readonly RateLimitWindow[] {
    return [...this.windows.values()];
  }

  /** Keeps [window] unless an equal or later reading of its kind is already kept. */
  private keep(window: RateLimitWindow): boolean {
    const kept = this.windows.get(window.kind);
    if (kept !== undefined && kept.observedAt.getTime() >= window.observedAt.getTime()) {
      return false;
    }
    this.windows.set(window.kind, window);
    return true;
  }

  private async persist(window: RateLimitWindow): Promise<void> {
    const values = {
      kind: window.kind,
      status: window.status,
      utilizationPercent: window.utilizationPercent,
      resetsAt: window.resetsAt,
      observedAt: window.observedAt,
      displayName: window.displayName ?? null,
    };

    try {
      await runLogged(
        this.context.logger,
        'claude.rateLimits.observe',
        this.context.db
          .insert(claudeRateLimits)
          .values(values)
          .onConflictDoUpdate({
            target: claudeRateLimits.kind,
            set: values,
            // A reading of another process can be older than the one in the table: it never wins.
            setWhere: sql`${claudeRateLimits.observedAt} < excluded.observed_at`,
          }),
      );
    } catch (error) {
      this.context.logger.warn(
        {
          op: 'claude.rateLimits.observe',
          layer: 'adapter',
          engine: 'claude',
          kind: window.kind,
          err: error,
        },
        'a rate-limit reading could not be kept; it is still shown until the next restart',
      );
    }
  }
}
