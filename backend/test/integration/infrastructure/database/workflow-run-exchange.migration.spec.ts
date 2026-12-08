import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0047_workflow_run_exchange.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
const NOW = new Date('2026-12-08T12:00:00.000Z');

/**
 * Where an imported run came from, the origin of decisions and remediations, and the two facts of the
 * exchange in the trail (plan 33, migration 0047).
 */
describe('migration 0047 — the exchange of runs', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    await query(
      `INSERT INTO workflow_versions (id, workflow_id, number, source, content_hash, format, valid, errors, warnings, origin, created_at, created_by)
       VALUES ('v1', NULL, 1, 'x', 'sha256:x', 'remote-claude/workflow@1', true, '[]', '[]', 'import', $1, 'u')`,
      [NOW],
    );
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  /** A run of the loose version, native or imported with [origin]. */
  const insert = (
    id: string,
    imported: { origin: string; hash: string } | null,
    by: string | null = 'u',
  ) =>
    query(
      `INSERT INTO workflow_runs (id, user_id, workflow_id, version_id, version, workflow_name, origin, trigger, inputs, status, depth, limits, cost_unit, created_at,
         origin_run_id, content_hash, imported_at, imported_by)
       VALUES ($1, 'u', NULL, 'v1', 1, 'W', $2, '{}', '{}', 'succeeded', 0, '{}', 'usd', $3, $4, $5, $6, $7)`,
      [
        id,
        imported === null ? 'native' : 'imported',
        NOW,
        imported?.origin ?? null,
        imported?.hash ?? null,
        imported === null ? null : NOW,
        imported === null ? null : by,
      ],
    );

  it('keeps the same package from entering twice, and a native run without import fields — S-90', async () => {
    await insert('r1', { origin: 'o1', hash: 'h1' });
    await insert('r2', { origin: 'o1', hash: 'h2' });
    await insert('n1', null);

    await expect(insert('r3', { origin: 'o1', hash: 'h1' })).rejects.toMatchObject({
      constraint: 'workflow_runs_imported_key',
    });
    await expect(insert('r4', { origin: 'o2', hash: 'h1' }, null)).rejects.toMatchObject({
      constraint: 'workflow_runs_imported_fields',
    });
  });

  it('gives decisions and remediations an origin, native by default', async () => {
    await query(
      `INSERT INTO workflow_remediations (id, run_id, action, by, at) VALUES ('m1', 'n1', 'pause', 'u', $1)`,
      [NOW],
    );

    expect((await query(`SELECT origin FROM workflow_remediations WHERE id = 'm1'`)).rows).toEqual([
      { origin: 'native' },
    ]);
    await expect(
      query(`UPDATE workflow_remediations SET origin = 'elsewhere' WHERE id = 'm1'`),
    ).rejects.toMatchObject({ constraint: 'workflow_remediations_origin_known' });
    await expect(query(`UPDATE decisions SET origin = 'elsewhere'`)).resolves.toBeDefined();
    const check = await query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'decisions_origin_known'`,
    );
    expect(String(check.rows[0]?.def)).toContain('imported');
  });

  it('accepts the two facts of the exchange in the trail', async () => {
    for (const kind of ['workflow.run.exported', 'workflow.run.imported']) {
      await query(
        `INSERT INTO audit_events (id, user_id, kind, subject_id, subject_label, at) VALUES ($1, 'u', $2, 's', 'l', $3)`,
        [`a-${kind}`, kind, NOW],
      );
    }

    expect((await query(`SELECT count(*)::int AS n FROM audit_events`)).rows[0]).toEqual({ n: 2 });
    expect(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8')).toContain('Reversal plan');
  });
});
