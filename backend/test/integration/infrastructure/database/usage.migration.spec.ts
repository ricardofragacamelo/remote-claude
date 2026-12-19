import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUDIT_EVENT_KINDS } from '@domain/audit';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate, migrationFiles } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0037_usage.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);
const AT = '2026-11-29T12:00:00.000Z';

const TABLES = [
  'usage_turns',
  'usage_turn_models',
  'usage_settings',
  'usage_budgets',
  'usage_budget_alerts',
  'claude_rate_limits',
];

/**
 * The only strings the usage tables may hold: ids, a path, names of models, the closed
 * vocabularies each CHECK spells and the opaque baseline of numbers (plan 16, B-04, S-03). A new
 * text column that is not here is a column that could one day hold what a conversation said.
 */
const ALLOWED_TEXT = new Set([
  'usage_turns.turn_id',
  'usage_turns.user_id',
  'usage_turns.session_id',
  'usage_turns.engine',
  'usage_turns.conversation_id',
  'usage_turns.workspace_path',
  'usage_turns.outcome',
  'usage_turns.cost_basis',
  'usage_turn_models.turn_id',
  'usage_turn_models.model',
  'usage_turn_models.canonical_model',
  'usage_turn_models.price_basis',
  'usage_settings.user_id',
  'usage_settings.time_zone',
  'usage_settings.rate_currency',
  'usage_budgets.id',
  'usage_budgets.user_id',
  'usage_budgets.scope',
  'usage_budgets.folder',
  'usage_budgets.period',
  'usage_budgets.unit',
  'usage_budgets.mode',
  'usage_budget_alerts.id',
  'usage_budget_alerts.budget_id',
  'usage_budget_alerts.user_id',
  'claude_rate_limits.kind',
  'claude_rate_limits.status',
  'claude_rate_limits.display_name',
]);

/** The reversal plan written at the top of the migration, as the statements it lists. */
function reversalOf(sql: string): string {
  const block = sql.slice(sql.indexOf('-- Reversal plan:'), sql.indexOf('-- Never edit'));
  return block
    .split('\n')
    .map((line) => line.replace(/^--\s{0,3}/, ''))
    .filter((line) => /^(DROP TABLE)/.test(line))
    .join('\n');
}

/**
 * The migration of usage and cost (plan 16, B-04): six tables of numbers, three trail kinds, the
 * rows of before untouched — S-03, S-05.
 */
describe('migration 0037 — usage and cost', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    const before = mkdtempSync(path.join(tmpdir(), 'rc-migrations-'));
    for (const file of (await migrationFiles(MIGRATIONS)).filter((name) => name < MIGRATION)) {
      copyFileSync(path.join(MIGRATIONS, file), path.join(before, file));
    }
    await migrate(connection.pool, before);

    await connection.pool.query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ('01JUSAGEMIGRATION000000001', 'auth|owner', 'device.approved', 'd1', 'Pixel', $1)`,
      [AT],
    );

    await migrate(connection.pool, MIGRATIONS);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('applies over the migrations before it and keeps their rows — S-05', async () => {
    const rows = await connection.pool.query('SELECT "id", "kind" FROM "audit_events"');
    expect(rows.rows).toEqual([{ id: '01JUSAGEMIGRATION000000001', kind: 'device.approved' }]);
  });

  it.each([
    ['usage.budgetCreated', '01JUSAGEBUDGETCREATED00000'],
    ['usage.budgetUpdated', '01JUSAGEBUDGETUPDATED00000'],
    ['usage.budgetDeleted', '01JUSAGEBUDGETDELETED00000'],
  ])('accepts %s in the trail', async (kind, id) => {
    await connection.pool.query(
      `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
       VALUES ($1, 'auth|owner', $2, 'b1', 'day', $3)`,
      [id, kind, AT],
    );
  });

  it('takes every kind the domain knows — the CHECK and the list never drift apart', async () => {
    // The kinds a later migration added are not this one's to take (plan 14, 0038; plan 35, 0054).
    const later: readonly string[] = [
      'audit.exported',
      'decision.answered',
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
    ];
    const known = AUDIT_EVENT_KINDS.filter(
      (kind) => !later.includes(kind) && !kind.startsWith('workflow.'),
    );
    for (const [index, kind] of known.entries()) {
      await connection.pool.query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ($1, 'auth|owner', $2, 's', 's', $3)`,
        [`01JUSAGEEVERY${String(index).padStart(13, '0')}`, kind, AT],
      );
    }
    const rows = await connection.pool.query(
      `SELECT count(DISTINCT "kind")::int AS "kinds" FROM "audit_events" WHERE "id" LIKE '01JUSAGEEVERY%'`,
    );
    expect(rows.rows[0]?.kinds).toBe(known.length);
  });

  it('has no column of free text beyond ids, a path, models and closed vocabularies — S-03', async () => {
    const columns = await connection.pool.query<{ table_name: string; column_name: string }>(
      `SELECT "table_name", "column_name" FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = ANY($1)
          AND data_type IN ('text', 'character varying', 'character')`,
      [TABLES],
    );
    const text = columns.rows.map((row) => `${row.table_name}.${row.column_name}`);

    expect(text.filter((column) => !ALLOWED_TEXT.has(column))).toEqual([]);
    expect(text.length).toBeGreaterThan(0);
  });

  it('keeps money in nano-dollars and refuses a negative cost', async () => {
    await connection.pool.query(
      `INSERT INTO "usage_turns" ("turn_id", "user_id", "session_id", "engine", "conversation_id",
         "workspace_path", "completed_at", "duration_ms", "outcome", "cost_usd", "cost_basis")
       VALUES ('t1', 'auth|owner', 's1', 'claude', 'c1', '/srv/app', $1, 10, 'completed',
         0.000000001, 'exact')`,
      [AT],
    );
    const row = await connection.pool.query(
      `SELECT "cost_usd" FROM "usage_turns" WHERE "turn_id" = 't1'`,
    );

    expect(row.rows[0]).toEqual({ cost_usd: '0.000000001' });
    await expect(
      connection.pool.query(
        `INSERT INTO "usage_turns" ("turn_id", "user_id", "session_id", "engine", "conversation_id",
           "workspace_path", "completed_at", "duration_ms", "outcome", "cost_usd", "cost_basis")
         VALUES ('t2', 'auth|owner', 's1', 'claude', 'c1', '/srv/app', $1, 10, 'completed', -1, 'exact')`,
        [AT],
      ),
    ).rejects.toMatchObject({ constraint: 'usage_turns_cost_not_negative' });
  });

  it('refuses an outcome or a basis outside the vocabulary', async () => {
    await expect(
      connection.pool.query(
        `INSERT INTO "usage_turns" ("turn_id", "user_id", "session_id", "engine", "conversation_id",
           "workspace_path", "completed_at", "duration_ms", "outcome", "cost_basis")
         VALUES ('t3', 'auth|owner', 's1', 'claude', 'c1', '/srv/app', $1, 10, 'error_max_turns', 'exact')`,
        [AT],
      ),
    ).rejects.toMatchObject({ constraint: 'usage_turns_outcome_known' });
  });

  it('keeps one live budget per scope and period, and lets a deleted one go', async () => {
    const insert = (id: string, deleted: string | null): Promise<unknown> =>
      connection.pool.query(
        `INSERT INTO "usage_budgets" ("id", "user_id", "scope", "folder", "period", "unit",
           "limit_value", "thresholds", "mode", "push", "deleted_at")
         VALUES ($1, 'auth|owner', 'folder', '/srv/app', 'day', 'usd', 10, '{50,80,100}', 'block', false, $2)`,
        [id, deleted],
      );

    await insert('b1', AT);
    await insert('b2', null);
    await expect(insert('b3', null)).rejects.toMatchObject({
      constraint: 'usage_budgets_live_scope_key',
    });
  });

  it('raises an alert once per budget, period and threshold', async () => {
    const alert = (id: string): Promise<unknown> =>
      connection.pool.query(
        `INSERT INTO "usage_budget_alerts" ("id", "budget_id", "user_id", "period_start", "threshold",
           "spent", "limit_value", "created_at")
         VALUES ($1, 'b2', 'auth|owner', $2, 80, 8, 10, $2)`,
        [id, AT],
      );

    await alert('a1');
    await expect(alert('a2')).rejects.toMatchObject({ constraint: 'usage_budget_alerts_once_key' });
  });

  it('changes nothing when it runs again — idempotência', async () => {
    const before = await connection.pool.query('SELECT count(*) FROM "usage_turns"');
    await connection.pool.query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
    const after = await connection.pool.query('SELECT count(*) FROM "usage_turns"');

    expect(after.rows).toEqual(before.rows);
  });

  it('goes back by the reversal its header describes — S-05', async () => {
    await connection.pool
      .query(`DELETE FROM "audit_events" WHERE "kind" LIKE 'usage.%'`)
      .catch(() => undefined);
    await connection.pool.query(reversalOf(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8')));

    const left = await connection.pool.query<{ table_name: string }>(
      `SELECT "table_name" FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ANY($1)`,
      [TABLES],
    );
    expect(left.rows).toEqual([]);
  });
});
