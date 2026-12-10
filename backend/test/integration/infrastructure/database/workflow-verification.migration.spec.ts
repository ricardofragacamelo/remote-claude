import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0050_workflow_verification.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** The verification of the chained work (plan 34, F2): keys of titles, a wait, a kind of the trail. */
describe('migration 0050 — the verification of the chained work', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  const definitionOf = async (name: string) =>
    (
      await query(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1`, [
        name,
      ])
    ).rows[0]?.def as string;

  it('gives a decision the key of its title and its parameters', async () => {
    const { rows } = await query(
      `SELECT column_name, data_type FROM information_schema.columns
       WHERE table_name = 'decisions' AND column_name IN ('title_key', 'title_params') ORDER BY column_name`,
    );

    expect(rows).toEqual([
      { column_name: 'title_key', data_type: 'text' },
      { column_name: 'title_params', data_type: 'jsonb' },
    ]);
  });

  it('lets a run wait for a command, and the trail say a verification', async () => {
    expect(await definitionOf('workflow_waits_kind_known')).toContain("'command'");
    expect(await definitionOf('audit_events_kind_known')).toContain("'workflow.verified'");
    expect(await definitionOf('audit_events_kind_known')).toContain("'workflow.run.imported'");
  });

  it('changes nothing when it runs again — idempotência', async () => {
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));

    expect(await definitionOf('workflow_waits_kind_known')).toContain("'command'");
  });
});
