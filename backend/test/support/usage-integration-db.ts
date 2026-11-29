import { sql } from 'drizzle-orm';

import type { UsageScope } from '@application/usage';
import type { Database } from '@infra/database/connection';

/** What {@link insertBulkTurns} writes: `count` turns of one user, one second apart. */
export interface BulkTurns {
  /** The prefix of every `turn_id` — `<prefix>-<n>`, so a test can remove only its own. */
  readonly prefix: string;
  readonly count: number;
  readonly userId: string;
  readonly folder: string;
  /** The `completed_at` of the first turn; each next one is a second later. */
  readonly start: Date;
  /** The `recorded_at` of every turn — before the clock of the repository, or a frozen export misses them. */
  readonly recordedAt: Date;
  /** Whether each turn gets one model row (`opus`, 10 input tokens, $0.000001). */
  readonly withModel: boolean;
}

/**
 * Writes many turns in two statements, with `generate_series` — what a ceiling of a hundred
 * thousand rows (S-51) or a page boundary of the export costs in a test without a hundred thousand
 * round trips.
 */
export async function insertBulkTurns(db: Database, bulk: BulkTurns): Promise<void> {
  // One long statement per table: inside a transaction of its own, without the pool's statement
  // timeout — under the load of a full gate run a hundred thousand rows can take longer than it.
  await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL statement_timeout = 0`);
    await insertBulk(tx, bulk);
  });
}

/** The two statements of {@link insertBulkTurns}, on whatever runs them. */
async function insertBulk(db: Pick<Database, 'execute'>, bulk: BulkTurns): Promise<void> {
  await db.execute(sql`
    INSERT INTO usage_turns (turn_id, user_id, session_id, engine, conversation_id, workspace_path,
      completed_at, duration_ms, outcome, cost_usd, cost_basis, recorded_at)
    SELECT ${bulk.prefix} || '-' || n, ${bulk.userId}, ${bulk.prefix} || '-session', 'claude',
      ${bulk.prefix} || '-conv', ${bulk.folder},
      ${bulk.start}::timestamptz + make_interval(secs => n), 1000, 'completed', 0.000001, 'exact',
      ${bulk.recordedAt}
    FROM generate_series(1, ${bulk.count}) AS n`);

  if (bulk.withModel) {
    await db.execute(sql`
      INSERT INTO usage_turn_models (turn_id, model, tokens_input, cost_usd, price_basis)
      SELECT ${bulk.prefix} || '-' || n, 'opus', 10, 0.000001, 'list'
      FROM generate_series(1, ${bulk.count}) AS n`);
  }
}

/** Removes the turns {@link insertBulkTurns} wrote under [prefix] — their models go with them. */
export async function removeBulkTurns(db: Database, prefix: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SET LOCAL statement_timeout = 0`);
    await tx.execute(sql`DELETE FROM usage_turns WHERE turn_id LIKE ${`${prefix}-%`}`);
  });
}

/** Every usage turn and model gone — what isolates one test of a suite from the next. */
export async function clearUsage(db: Database): Promise<void> {
  await db.execute(sql`TRUNCATE TABLE usage_turns CASCADE`);
}

/** How many rows [table] has where [column] is [value] — or in all, without a filter. */
export async function countUsageRows(
  db: Database,
  table: 'usage_turns' | 'usage_turn_models',
  turnIdLike = '%',
): Promise<number> {
  const result = await db.execute<{ count: number }>(
    sql`SELECT count(*)::int AS count FROM ${sql.identifier(table)} WHERE turn_id LIKE ${turnIdLike}`,
  );
  return Number(result.rows[0]?.count ?? 0);
}

/** November 2026, every model and folder of `auth|alice` — what a test narrows from. */
export function aUsageScope(overrides: Partial<UsageScope> = {}): UsageScope {
  return {
    userId: 'auth|alice',
    from: new Date('2026-11-01T00:00:00.000Z'),
    to: new Date('2026-12-01T00:00:00.000Z'),
    models: [],
    folder: null,
    recordedUpTo: null,
    ...overrides,
  };
}
