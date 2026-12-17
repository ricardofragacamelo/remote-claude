import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { bootInstallation, readStoredSettings } from '@infra/config/installation-settings/boot';
import { ENGINE_ENVIRONMENTS } from '@infra/modules/engines';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { testEnvironment } from '../../../../support/app/test-app';

/** Nobody listens here: a database that does not answer. */
const NOWHERE = 'postgres://nobody:nothing@127.0.0.1:1/nothing';

/**
 * What the boot reads of `installation_settings` before the container exists (ADR-033) — against a
 * real PostgreSQL, the first boot (no table yet) included.
 */
describe('the stored values, read at boot', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const store = (key: string, value: string) =>
    connection.pool.query(
      `INSERT INTO "installation_settings" ("key", "value", "revision", "updated_by")
       VALUES ($1, $2, 'r-1', 'auth|operator')`,
      [key, value],
    );

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('a database with no table yet is a table with no rows — S-09', async () => {
    expect(await readStoredSettings(database.url)).toEqual({});
  });

  it('a database that does not answer stops the boot — S-16', async () => {
    await expect(readStoredSettings(NOWHERE)).rejects.toThrow();
  });

  it('reads every row as a map of variable to value, "" included — S-10, S-11', async () => {
    await migrate(connection.pool);
    await store('RC_SESSION_MAX_TURNS', '25');
    await store('RC_WORKFLOW_MAX_TIMEOUT', '');

    expect(await readStoredSettings(database.url)).toEqual({
      RC_SESSION_MAX_TURNS: '25',
      RC_WORKFLOW_MAX_TIMEOUT: '',
    });
  });

  it('the boot puts the rows over the environment, and sets aside the one the validator refuses — S-10, S-12', async () => {
    testEnvironment(database.url, 'http://127.0.0.1:1/realms/suite');
    await connection.pool.query('TRUNCATE "installation_settings"');
    await store('RC_SESSION_MAX_TURNS', '25');
    await store('RC_SESSION_MAX_CONCURRENT', 'many');
    await store('RC_NOT_A_VARIABLE', 'x');

    const boot = await bootInstallation(['node', 'main.js'], ENGINE_ENVIRONMENTS);

    expect(boot.raw['RC_SESSION_MAX_TURNS']).toBe('25');
    expect(boot.raw['RC_SESSION_MAX_CONCURRENT']).toBe('10');
    expect(boot.settings.accepted).toEqual({ RC_SESSION_MAX_TURNS: '25' });
    expect([...boot.settings.rejected]).toEqual([['RC_SESSION_MAX_CONCURRENT', 'invalid']]);
    expect(boot.settings.unknown).toEqual(['RC_NOT_A_VARIABLE']);
  });

  it('with `--env-only` the rows are read and none is used — S-80', async () => {
    testEnvironment(database.url, 'http://127.0.0.1:1/realms/suite');

    const boot = await bootInstallation(['node', 'main.js', '--env-only'], ENGINE_ENVIRONMENTS);

    expect(boot.settings.tableIgnored).toBe(true);
    expect(boot.settings.accepted).toEqual({});
    expect(boot.raw['RC_SESSION_MAX_TURNS']).toBe('100');
  });

  it('a `--set DATABASE_URL` is where the rows are read from — S-131', async () => {
    testEnvironment(NOWHERE, 'http://127.0.0.1:1/realms/suite');

    const boot = await bootInstallation(
      ['node', 'main.js', '--set', `DATABASE_URL=${database.url}`],
      ENGINE_ENVIRONMENTS,
    );

    expect(boot.settings.accepted).toEqual({ RC_SESSION_MAX_TURNS: '25' });
    expect(boot.raw['DATABASE_URL']).toBe(database.url);
  });
});
