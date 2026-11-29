import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { PersistentRateLimitStore } from '@adapter/outbound/engines/claude/persistent-rate-limit.store';
import type { RateLimitWindow } from '@domain/engines/claude';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { waitFor } from '../../../../../support/app/wait-for';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

type KeptRow = {
  readonly kind: string;
  readonly status: string;
  readonly utilization_percent: number | null;
  readonly observed_at: Date;
  readonly display_name: string | null;
};

function aWindow(overrides: Partial<RateLimitWindow> = {}): RateLimitWindow {
  return {
    kind: 'five_hour',
    status: 'allowed',
    utilizationPercent: 40,
    resetsAt: new Date('2026-11-29T17:00:00.000Z'),
    observedAt: new Date('2026-11-29T12:00:00.000Z'),
    ...overrides,
  };
}

/**
 * `claude_rate_limits` — the latest reading of each window of the account, kept across a restart
 * (plan 16, B-11, D-09), against a real PostgreSQL 18.
 */
describe('PersistentRateLimitStore — plan 16, B-11, D-09', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  afterEach(async () => {
    await connection.db.execute(sql`TRUNCATE TABLE claude_rate_limits`);
  });

  const store = (): PersistentRateLimitStore =>
    new PersistentRateLimitStore(aPersistenceContext(connection.db));

  async function kept(): Promise<KeptRow[]> {
    const result = await connection.db.execute<KeptRow>(
      sql`SELECT kind, status, utilization_percent, observed_at, display_name
          FROM claude_rate_limits ORDER BY kind`,
    );
    return result.rows;
  }

  const keptUtilization = async (): Promise<(number | null)[]> =>
    (await kept()).map((row) => row.utilization_percent);

  it('writes a reading through to the table', async () => {
    store().observe(aWindow({ status: 'allowedWarning', utilizationPercent: 85 }));

    const rows = await waitFor('the reading kept', kept, (all) => all.length === 1);

    expect(rows[0]).toMatchObject({
      kind: 'five_hour',
      status: 'allowedWarning',
      utilization_percent: 85,
      display_name: null,
    });
  });

  it('never lets an older reading of another process replace the one in the table — S-56', async () => {
    store().observe(aWindow({ utilizationPercent: 70 }));
    await waitFor('the newer reading', keptUtilization, (all) => all[0] === 70);

    // A second process, which never saw the newer reading, observes an older one.
    store().observe(
      aWindow({ utilizationPercent: 10, observedAt: new Date('2026-11-29T11:00:00.000Z') }),
    );
    store().observe(aWindow({ kind: 'seven_day', utilizationPercent: 5 }));
    await waitFor('the other window', kept, (all) => all.length === 2);

    expect(await keptUtilization()).toEqual([70, 5]);
  });

  it('lets a later reading replace the one in the table', async () => {
    const first = store();
    first.observe(aWindow({ utilizationPercent: 20 }));
    await waitFor('the first reading', keptUtilization, (all) => all[0] === 20);

    first.observe(
      aWindow({ utilizationPercent: 60, observedAt: new Date('2026-11-29T13:00:00.000Z') }),
    );

    await waitFor('the later reading', keptUtilization, (all) => all[0] === 60);
  });

  it('loads what the last run kept when the application starts — D-09', async () => {
    const before = store();
    before.observe(aWindow({ utilizationPercent: 33 }));
    before.observe(
      aWindow({ kind: 'model_scoped:fable', displayName: 'Fable', utilizationPercent: 12 }),
    );
    await waitFor('both readings', kept, (all) => all.length === 2);

    const after = store();
    expect(after.current()).toEqual([]);
    await after.onApplicationBootstrap();

    expect(after.current()).toEqual(
      expect.arrayContaining([
        aWindow({ utilizationPercent: 33 }),
        aWindow({ kind: 'model_scoped:fable', displayName: 'Fable', utilizationPercent: 12 }),
      ]),
    );
  });

  it('keeps a window this build has no name for under its raw name — S-55', async () => {
    store().observe(aWindow({ kind: 'thirty_day_future', utilizationPercent: 1 }));
    await waitFor('the unknown window', kept, (all) => all.length === 1);

    const restarted = store();
    await restarted.onApplicationBootstrap();

    expect(restarted.current().map((window) => window.kind)).toEqual(['thirty_day_future']);
  });

  it('reads a status the table should not hold as allowed', async () => {
    await connection.db.execute(sql`ALTER TABLE claude_rate_limits
      DROP CONSTRAINT claude_rate_limits_status_known`);
    await connection.db.execute(sql`INSERT INTO claude_rate_limits (kind, status, observed_at)
      VALUES ('five_hour', 'paused', now())`);

    try {
      const restarted = store();
      await restarted.onApplicationBootstrap();

      expect(restarted.current()[0]).toMatchObject({ kind: 'five_hour', status: 'allowed' });
    } finally {
      await connection.db.execute(sql`DELETE FROM claude_rate_limits`);
      await connection.db.execute(sql`ALTER TABLE claude_rate_limits
        ADD CONSTRAINT claude_rate_limits_status_known
        CHECK (status IN ('allowed', 'allowedWarning', 'rejected'))`);
    }
  });

  it('ignores, in memory, a reading no later than the one it keeps — S-56, S-57', async () => {
    const same = store();
    same.observe(aWindow({ utilizationPercent: 50 }));
    same.observe(aWindow({ utilizationPercent: 99 }));
    same.observe(
      aWindow({ utilizationPercent: 1, observedAt: new Date('2026-11-29T10:00:00.000Z') }),
    );

    expect(same.current().map((window) => window.utilizationPercent)).toEqual([50]);
    await waitFor('the first reading', keptUtilization, (all) => all[0] === 50);
  });

  describe('when the table cannot be reached', () => {
    async function withoutTheTable(run: (log: RecordingLogger) => Promise<void>): Promise<void> {
      await connection.db.execute(
        sql`ALTER TABLE claude_rate_limits RENAME TO claude_rate_limits_away`,
      );
      try {
        await run(new RecordingLogger());
      } finally {
        await connection.db.execute(
          sql`ALTER TABLE claude_rate_limits_away RENAME TO claude_rate_limits`,
        );
      }
    }

    const warnings = (log: RecordingLogger, op: string) =>
      log.withOp(op).filter((line) => line.level === 'warn');

    it('starts with nothing, and says so, when the last run’s readings cannot be read', async () => {
      await withoutTheTable(async (log) => {
        const restarted = new PersistentRateLimitStore(
          aPersistenceContext(connection.db, { logger: log.logger }),
        );

        await expect(restarted.onApplicationBootstrap()).resolves.toBeUndefined();

        expect(restarted.current()).toEqual([]);
        expect(warnings(log, 'claude.rateLimits.load')).toHaveLength(1);
      });
    });

    it('keeps showing a reading it could not write, and says so', async () => {
      await withoutTheTable(async (log) => {
        const failing = new PersistentRateLimitStore(
          aPersistenceContext(connection.db, { logger: log.logger }),
        );

        failing.observe(aWindow({ utilizationPercent: 77 }));

        await waitFor(
          'the warning',
          () => Promise.resolve(warnings(log, 'claude.rateLimits.observe')),
          (lines) => lines.length === 1,
        );
        expect(failing.current()[0]?.utilizationPercent).toBe(77);
      });
    });
  });
});
