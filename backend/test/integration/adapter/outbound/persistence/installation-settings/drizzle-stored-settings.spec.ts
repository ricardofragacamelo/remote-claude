import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { NOTHING_STORED } from '@domain/installation-settings';
import { DrizzleStoredSettings } from '@adapter/outbound/persistence/installation-settings/drizzle-stored-settings';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../../support/fakes/sequential-ids';

const OPERATOR = 'auth|operator';
const AT = new Date('2026-12-17T10:00:00.000Z');
const LATER = new Date('2026-12-17T11:00:00.000Z');

/**
 * `installation_settings` in a real PostgreSQL (ADR-033): every write and every removal names the
 * revision it read, and loses to whichever got there first — the condition is the database's.
 */
describe('the values the screen stored, in PostgreSQL', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let ids: SequentialIds;
  let store: DrizzleStoredSettings;

  const change = (key: string, value: string, at: Date = AT) => ({ key, value, by: OPERATOR, at });

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  beforeEach(async () => {
    await connection.pool.query('TRUNCATE "installation_settings"');
    ids = new SequentialIds();
    store = new DrizzleStoredSettings(
      aPersistenceContext(connection.db, { logger: new RecordingLogger().logger }),
      ids,
    );
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('reads nothing from an empty table — S-09', async () => {
    expect(await store.all()).toEqual([]);
  });

  it('stores a first value at "nothing stored", with who and when — S-26', async () => {
    const outcome = await store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED);

    expect(outcome).toEqual({
      kind: 'written',
      row: {
        key: 'RC_SESSION_MAX_TURNS',
        value: '25',
        revision: '01J00000000000000000000001',
        updatedAt: AT,
        updatedBy: OPERATOR,
      },
    });
    expect(await store.all()).toEqual(outcome.kind === 'written' ? [outcome.row] : []);
  });

  it('stores "" as a value, not as the absence of one — S-11', async () => {
    await store.write(change('RC_WORKFLOW_MAX_TIMEOUT', ''), NOTHING_STORED);

    expect((await store.all()).map((row) => [row.key, row.value])).toEqual([
      ['RC_WORKFLOW_MAX_TIMEOUT', ''],
    ]);
  });

  it('a first write that finds a row already there loses, telling the revision in force — S-57', async () => {
    const first = await store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED);

    const second = await store.write(change('RC_SESSION_MAX_TURNS', '30'), NOTHING_STORED);

    expect(second).toEqual({ kind: 'changed', revision: '01J00000000000000000000001' });
    expect(first.kind).toBe('written');
    expect((await store.all())[0]?.value).toBe('25');
  });

  it('replaces the value at the revision read, with a new revision and the new author — S-26', async () => {
    await store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED);

    const outcome = await store.write(
      { key: 'RC_SESSION_MAX_TURNS', value: '40', by: 'auth|other', at: LATER },
      '01J00000000000000000000001',
    );

    expect(outcome).toEqual({
      kind: 'written',
      row: {
        key: 'RC_SESSION_MAX_TURNS',
        value: '40',
        revision: '01J00000000000000000000002',
        updatedAt: LATER,
        updatedBy: 'auth|other',
      },
    });
  });

  it('a write at a stale revision loses, telling the revision in force — S-57', async () => {
    await store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED);
    await store.write(change('RC_SESSION_MAX_TURNS', '26'), '01J00000000000000000000001');

    const outcome = await store.write(
      change('RC_SESSION_MAX_TURNS', '27'),
      '01J00000000000000000000001',
    );

    expect(outcome).toEqual({ kind: 'changed', revision: '01J00000000000000000000002' });
    expect((await store.all())[0]?.value).toBe('26');
  });

  it('a write naming a revision of a row somebody removed loses with "nothing stored" — S-58', async () => {
    const outcome = await store.write(
      change('RC_SESSION_MAX_TURNS', '25'),
      '01J00000000000000000000009',
    );

    expect(outcome).toEqual({ kind: 'changed', revision: NOTHING_STORED });
    expect(await store.all()).toEqual([]);
  });

  it('removes the row at the revision read — S-47', async () => {
    await store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED);

    expect(await store.remove('RC_SESSION_MAX_TURNS', '01J00000000000000000000001')).toBe(
      'removed',
    );
    expect(await store.all()).toEqual([]);
  });

  it('a removal at a stale revision loses, and the row stays — S-58', async () => {
    await store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED);
    await store.write(change('RC_SESSION_MAX_TURNS', '26'), '01J00000000000000000000001');

    const outcome = await store.remove('RC_SESSION_MAX_TURNS', '01J00000000000000000000001');

    expect(outcome).toEqual({ kind: 'changed', revision: '01J00000000000000000000002' });
    expect(await store.all()).toHaveLength(1);
  });

  it('a removal of a row that is not there says "nothing stored" — S-49', async () => {
    expect(await store.remove('RC_SESSION_MAX_TURNS', '01J00000000000000000000001')).toEqual({
      kind: 'changed',
      revision: NOTHING_STORED,
    });
  });

  it('lists every row by key, one per variable — S-25', async () => {
    await store.write(change('RC_WORKFLOW_MAX_DEPTH', '3'), NOTHING_STORED);
    await store.write(change('LOG_LEVEL', 'debug'), NOTHING_STORED);
    await store.write(change('RC_AUDIT_RETENTION_DAYS', '30'), NOTHING_STORED);

    expect((await store.all()).map((row) => row.key)).toEqual([
      'LOG_LEVEL',
      'RC_AUDIT_RETENTION_DAYS',
      'RC_WORKFLOW_MAX_DEPTH',
    ]);
  });

  it('two first writes of the same variable at once: exactly one wins — S-57', async () => {
    const outcomes = await Promise.all([
      store.write(change('RC_SESSION_MAX_TURNS', '25'), NOTHING_STORED),
      store.write(change('RC_SESSION_MAX_TURNS', '30'), NOTHING_STORED),
    ]);

    expect(outcomes.filter((outcome) => outcome.kind === 'written')).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.kind === 'changed')).toHaveLength(1);
    expect(await store.all()).toHaveLength(1);
  });
});
