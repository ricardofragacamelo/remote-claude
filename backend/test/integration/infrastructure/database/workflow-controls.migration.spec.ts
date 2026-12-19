import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUDIT_EVENT_KINDS } from '@domain/audit';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0043_workflow_controls.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/**
 * The migration of the controls of a run and the policy of a workflow's session (plan 32, B-27,
 * B-29): `workflow.controlled` in the trail, and why nobody was asked about a request.
 */
describe('migration 0043 — the controls of a run and the channel of a request', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const request = (id: string, via: string | null) =>
    query(
      `INSERT INTO "permission_requests" ("id", "user_id", "session_id", "tool_name", "input",
         "risk_hint", "status", "decision", "auto", "resolved_by", "via", "requested_at", "expires_at")
       VALUES ($1, 'auth|owner', 's1', 'Bash', '{}', 'read', 'resolved', 'allow', true,
         'auth|owner', $2, now(), now())`,
      [id, via],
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

  // The kinds that came after it (0044 and on) are not this migration's to accept.
  const known = AUDIT_EVENT_KINDS.filter(
    (kind) =>
      ![
        'workflow.exported',
        'workflow.imported',
        'workflow.importRefused',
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

  it('takes every kind of the trail the domain knows, workflow.controlled included', async () => {
    for (const [index, kind] of known.entries()) {
      await query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ($1, 'auth|owner', $2, 's', 'l', now())`,
        [`01JWFC0EVENT${String(index).padStart(14, '0')}`, kind],
      );
    }
    expect(AUDIT_EVENT_KINDS).toContain('workflow.controlled');
  });

  it('keeps why nobody was asked, and refuses a channel it does not know', async () => {
    for (const [index, via] of [
      null,
      'rule',
      'allowAll',
      'readOnly',
      'sessionPolicy',
      'rulesOnly',
    ].entries()) {
      await request(`request-${String(index)}`, via);
    }
    const rows = await query(`SELECT count(*) AS "count" FROM "permission_requests"`);
    expect(Number(rows.rows[0]?.count)).toBe(6);

    await expect(request('request-bad', 'whim')).rejects.toThrow(/permission_requests_via_known/);
  });

  it('changes nothing when it runs again — idempotência', async () => {
    const before = await query('SELECT "id", "via" FROM "permission_requests" ORDER BY "id"');
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
    const after = await query('SELECT "id", "via" FROM "permission_requests" ORDER BY "id"');

    expect(after.rows).toEqual(before.rows);
  });
});
