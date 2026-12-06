import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { AuditView } from '@application/audit';
import { DrizzleAuditViewStore } from '@adapter/outbound/persistence/audit/drizzle-audit-view.store';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

const OWNER = 'auth|owner';
const AT = new Date('2026-12-05T10:00:00.000Z');

function aView(id: string, name: string): AuditView {
  return { id, userId: OWNER, name, filters: { kind: 'shell' }, createdAt: AT, updatedAt: AT };
}

/** The saved views in a real PostgreSQL — the unique keys are the database's (plan 14, B-23). */
describe('the saved views of the trail, stored', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let store: DrizzleAuditViewStore;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    store = new DrizzleAuditViewStore(
      aPersistenceContext(connection.db, { logger: new RecordingLogger().logger }),
    );
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('a rename to a name taken is refused by the key, not by a read before it — S-100', async () => {
    await store.insert(aView('01JF0000000000000000000V01', 'mine'), 'k1');
    await store.insert(aView('01JF0000000000000000000V02', 'other'), 'k2');

    expect(
      await store.update({ ...aView('01JF0000000000000000000V02', 'mine'), updatedAt: new Date() }),
    ).toBe('nameTaken');
    expect((await store.listOf(OWNER)).map((view) => view.name)).toEqual(['mine', 'other']);
  });

  it('a write the database refuses for another reason is not a name taken: it goes up', async () => {
    await expect(store.update(aView('01JF0000000000000000000V01', '   '))).rejects.toThrow();
  });
});
