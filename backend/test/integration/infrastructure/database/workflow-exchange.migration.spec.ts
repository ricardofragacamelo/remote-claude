import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUDIT_EVENT_KINDS } from '@domain/audit';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0044_workflow_exchange.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** The migration of the exchange of workflows in the trail (plan 32, B-34): three kinds. */
describe('migration 0044 — the exchange of workflows in the trail', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const event = (id: string, kind: string) =>
    query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ($1, 'auth|owner', $2, 's', 'l', now())`,
      [id, kind],
    );

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  // The kinds that came after it (0047 and on) are not this migration's to accept.
  const known = AUDIT_EVENT_KINDS.filter(
    (kind) =>
      ![
        'workflow.run.exported',
        'workflow.run.imported',
        'workflow.verified',
        'workflow.committed',
        'permission.workflowClaimed',
        'permission.workflowAnswered',
        'permission.handedOver',
        'workflow.builderOpened',
        'workflow.builderProposed',
        'workflow.builderClosed',
        'installationSetting.changed',
        'installationSetting.reset',
        'mail.testSent',
        'workflow.delivered',
        'workflow.scheduleMissed',
      ].includes(kind),
  );

  it('takes every kind of the trail the domain knows, the exchange included', async () => {
    for (const [index, kind] of known.entries()) {
      await event(`01JWFX0EVENT${String(index).padStart(14, '0')}`, kind);
    }
    const kinds = await query(`SELECT count(DISTINCT "kind") AS "count" FROM "audit_events"`);

    expect(Number(kinds.rows[0]?.count)).toBe(known.length);
    expect(AUDIT_EVENT_KINDS).toEqual(
      expect.arrayContaining(['workflow.exported', 'workflow.imported', 'workflow.importRefused']),
    );
  });

  it('refuses a kind it does not know', async () => {
    await expect(event('01JWFX0EVENTBAD00000000000', 'workflow.shared')).rejects.toThrow(
      /audit_events_kind_known/,
    );
  });

  it('changes nothing when it runs again — idempotência', async () => {
    const before = await query('SELECT count(*) FROM "audit_events"');
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
    const after = await query('SELECT count(*) FROM "audit_events"');

    expect(after.rows).toEqual(before.rows);
  });
});
