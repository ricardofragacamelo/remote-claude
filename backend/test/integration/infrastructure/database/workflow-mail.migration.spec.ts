import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const KINDS = ['mail.testSent', 'workflow.delivered'];

/** The mail of workflows (plan 37, F1): addresses, deliveries, the language of an activation. */
describe('migration 0057 — the mail of the workflows', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const columns = async (table: string) =>
    (
      await query(
        `SELECT column_name, is_nullable FROM information_schema.columns
         WHERE table_name = $1 ORDER BY ordinal_position`,
        [table],
      )
    ).rows.map(
      (row: { column_name: string; is_nullable: string }) =>
        `${row.column_name}:${row.is_nullable}`,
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

  it('creates the two tables, and the language of an activation, nullable', async () => {
    expect(await columns('user_mail_addresses')).toEqual([
      'user_id:NO',
      'address:NO',
      'verified_by:NO',
      'first_seen_at:NO',
      'last_seen_at:NO',
      'last_test_at:YES',
    ]);
    // The columns of 0057, before the answer of a webhook that 0058 adds at the end.
    expect((await columns('workflow_deliveries')).slice(0, 14)).toEqual([
      'id:NO',
      'run_id:NO',
      'item:YES',
      'step:NO',
      'visit:NO',
      'channel:NO',
      'reference:NO',
      'status:NO',
      'outcome:YES',
      'attempts:NO',
      'resend_count:NO',
      'claimed_by:NO',
      'created_at:NO',
      'updated_at:NO',
    ]);
    expect(await columns('workflow_activations')).toContain('locale:YES');
  });

  it('refuses an address of another verifier, or out of size', async () => {
    await expect(
      query(
        `INSERT INTO user_mail_addresses (user_id, address, verified_by, first_seen_at, last_seen_at)
         VALUES ('u', 'a@b.c', 'self', now(), now())`,
      ),
    ).rejects.toThrow(/verified_by_known/);
    await expect(
      query(
        `INSERT INTO user_mail_addresses (user_id, address, first_seen_at, last_seen_at)
         VALUES ('u', 'ab', now(), now())`,
      ),
    ).rejects.toThrow(/address_length/);
  });

  it('accepts the two kinds of the trail, and is idempotent', async () => {
    for (const [index, kind] of KINDS.entries()) {
      await query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ($1, 'auth|owner', $2, 'run-1', 'Mandar', now())`,
        [`01JMAIL0EVENT0000000000000${String(index)}`, kind],
      );
    }
    await expect(
      query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ('01JMAIL0EVENT00000000000099', 'u', 'mail.lost', 's', 'l', now())`,
      ),
    ).rejects.toThrow(/audit_events_kind_known/);
    await migrate(connection.pool);
    expect(await columns('workflow_deliveries')).toHaveLength(15);
  });
});
