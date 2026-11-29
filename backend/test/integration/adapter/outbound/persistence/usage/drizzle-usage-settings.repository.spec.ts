import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleUsageSettingsRepository } from '@adapter/outbound/persistence/usage/drizzle-usage-settings.repository';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

const USER = 'auth|settings';

/** `usage_settings` against a real PostgreSQL 18 (plan 16, B-13). */
describe('DrizzleUsageSettingsRepository — plan 16, B-13', () => {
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
    await connection.db.execute(sql`TRUNCATE TABLE usage_settings`);
  });

  const repository = (): DrizzleUsageSettingsRepository =>
    new DrizzleUsageSettingsRepository(aPersistenceContext(connection.db));

  it('answers no zone and no rate for a user who never saved any', async () => {
    expect(await repository().read(USER)).toEqual({ timeZone: null, rate: null });
  });

  it('saves the settings, and a second save replaces the first', async () => {
    const saved = await repository().save(USER, {
      timeZone: 'America/Sao_Paulo',
      rate: { currency: 'BRL', value: '5.4321', informedOn: '2026-11-29' },
    });
    const replaced = await repository().save(USER, { timeZone: 'UTC', rate: null });

    expect(saved).toEqual({
      timeZone: 'America/Sao_Paulo',
      rate: { currency: 'BRL', value: '5.4321', informedOn: '2026-11-29' },
    });
    expect(replaced).toEqual({ timeZone: 'UTC', rate: null });
    expect(await repository().read(USER)).toEqual({ timeZone: 'UTC', rate: null });
    const rows = await connection.db.execute(sql`SELECT 1 FROM usage_settings`);
    expect(rows.rows).toHaveLength(1);
  });

  it('reads a rate back without the zeros the column pads it with', async () => {
    await repository().save(USER, {
      timeZone: 'UTC',
      rate: { currency: 'EUR', value: '5.4321', informedOn: '2026-11-29' },
    });
    await repository().save('auth|whole', {
      timeZone: 'UTC',
      rate: { currency: 'EUR', value: '6', informedOn: '2026-11-29' },
    });

    expect((await repository().read(USER)).rate?.value).toBe('5.4321');
    expect((await repository().read('auth|whole')).rate?.value).toBe('6');
  });

  it('knows a zone of the database, and not one it never heard of — S-63', async () => {
    expect(await repository().isKnown('America/Sao_Paulo')).toBe(true);
    expect(await repository().isKnown('Mars/Olympus')).toBe(false);
  });
});
