import { sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleUsageRepository } from '@adapter/outbound/persistence/usage/drizzle-usage.repository';
import {
  modelsJoin,
  scopeWhere,
  TOTALS_COLUMNS,
} from '@adapter/outbound/persistence/usage/usage-sql';
import type { UsageScope } from '@application/usage';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

/** The volume of D-06: a million turns, a hundred users — ten thousand turns each, over a year. */
const TURNS = 1_000_000;
const USERS = 100;
const NOW = new Date('2026-11-29T12:00:00.000Z');

/** The target of D-06 for one aggregation, at the 95th percentile. */
const TARGET_MS = 200;

/** One user's last thirty days, unfiltered. */
const SCOPE: UsageScope = {
  userId: 'auth|u7',
  from: new Date('2026-10-30T12:00:00.000Z'),
  to: NOW,
  models: [],
  folder: null,
  recordedUpTo: null,
};

/** The 95th percentile of [runs] timings of [query], in milliseconds. */
async function p95(query: () => Promise<unknown>, runs = 10): Promise<number> {
  const timings: number[] = [];
  for (let run = 0; run < runs; run += 1) {
    const startedAt = performance.now();
    await query();
    timings.push(performance.now() - startedAt);
  }
  timings.sort((a, b) => a - b);
  return timings[Math.ceil(runs * 0.95) - 1] ?? Number.POSITIVE_INFINITY;
}

/** Every node of a JSON plan, flattened. */
function nodesOf(plan: Record<string, unknown>): Record<string, unknown>[] {
  const children = (plan['Plans'] as Record<string, unknown>[] | undefined) ?? [];
  return [plan, ...children.flatMap(nodesOf)];
}

/**
 * The aggregations of the usage screen over the volume of D-06 (plan 16, B-09, S-44): a million
 * turns with their models, read on the indexes of the migration under the target of 200 ms.
 */
describe('the usage reads over a million turns — S-44', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let repository: DrizzleUsageRepository;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    // The load is one long statement each: a client of its own, without the pool's statement timeout.
    const loader = await connection.pool.connect();
    await loader.query('SET statement_timeout = 0');
    await loader.query(
      `INSERT INTO usage_turns (turn_id, user_id, session_id, engine, conversation_id, workspace_path,
         completed_at, duration_ms, outcome, cost_usd, cost_basis)
       SELECT 't' || n, 'auth|u' || (n % ${String(USERS)}), 's' || (n / 50), 'claude', 'c' || (n / 50),
         '/srv/p' || (n % 20), $1::timestamptz - (n * interval '31 seconds'), 1000, 'completed',
         0.001 * (n % 7), 'exact'
       FROM generate_series(1, ${String(TURNS)}) AS n`,
      [NOW.toISOString()],
    );
    await loader.query(
      `INSERT INTO usage_turn_models (turn_id, model, tokens_input, tokens_output, cost_usd, price_basis)
       SELECT 't' || n, CASE WHEN n % 3 = 0 THEN 'haiku' ELSE 'opus' END, n % 100, n % 300,
         0.001 * (n % 7), 'list'
       FROM generate_series(1, ${String(TURNS)}) AS n`,
    );
    await loader.query('ANALYZE usage_turns');
    await loader.query('ANALYZE usage_turn_models');
    loader.release();
    repository = new DrizzleUsageRepository(
      aPersistenceContext(connection.db, { clock: new FixedClock(NOW) }),
    );
  }, 300_000);

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('reads the period of one user on the index of the user and the instant', async () => {
    const query = new PgDialect().sqlToQuery(
      sql`SELECT ${TOTALS_COLUMNS} FROM usage_turns t ${modelsJoin(SCOPE)} WHERE ${scopeWhere(SCOPE)}`,
    );
    const result = await connection.pool.query<{ 'QUERY PLAN': Record<string, unknown>[] }>(
      `EXPLAIN (FORMAT JSON) ${query.sql}`,
      query.params,
    );
    const [explained] = result.rows[0]?.['QUERY PLAN'] ?? [];
    const scans = nodesOf((explained?.['Plan'] ?? {}) as Record<string, unknown>);

    expect(scans.map((node) => node['Index Name'])).toContain('usage_turns_user_completed_idx');
    expect(
      scans
        .filter((node) => node['Relation Name'] === 'usage_turns')
        .map((node) => node['Node Type']),
    ).not.toContain('Seq Scan');
  });

  it.each([
    ['the totals', (r: DrizzleUsageRepository) => r.totals(SCOPE)],
    [
      'the series by day',
      (r: DrizzleUsageRepository) => r.series(SCOPE, 'America/Sao_Paulo', 'day'),
    ],
    [
      'the breakdown by folder',
      (r: DrizzleUsageRepository) =>
        r.breakdown(SCOPE, {
          dimension: 'folder',
          sort: 'cost',
          order: 'desc',
          search: null,
          after: null,
          limit: 50,
        }),
    ],
    [
      'the breakdown by session',
      (r: DrizzleUsageRepository) =>
        r.breakdown(SCOPE, {
          dimension: 'session',
          sort: 'lastActivity',
          order: 'desc',
          search: null,
          after: null,
          limit: 50,
        }),
    ],
    ['the facets', (r: DrizzleUsageRepository) => r.facets(SCOPE)],
  ])('answers %s under the target — S-44', async (_label, query) => {
    expect(await p95(() => query(repository))).toBeLessThan(TARGET_MS);
  });
});
