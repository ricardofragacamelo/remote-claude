import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AUDIT_EVENT_KINDS } from '@domain/audit';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../support/containers/postgres';

const MIGRATION = '0040_decisions.sql';
const MIGRATIONS = path.resolve(
  import.meta.dirname,
  '../../../../src/infrastructure/database/migrations',
);

/** The columns a row of `decisions` is written with, in this order. */
const COLUMNS = [
  'id',
  'user_id',
  'idempotency_key',
  'source',
  'title',
  'questions',
  'evidence',
  'status',
  'answer',
  'created_at',
  'blocks',
  'on_deadline',
  'answered_by',
  'answered_from',
  'reminders_sent',
] as const;

type Column = (typeof COLUMNS)[number];

/** The migration of the decision box (plan 31, B-05): the table, its CHECKs and the trail's kind. */
describe('migration 0040 — the decision box', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  const query = (text: string, values: unknown[] = []) => connection.pool.query(text, values);
  const placeholders = COLUMNS.map((_, index) => '$' + String(index + 1)).join(', ');
  const insert = (id: string, extra: Partial<Record<Column, unknown>> = {}) => {
    const row: Record<Column, unknown> = {
      id,
      user_id: 'auth|owner',
      idempotency_key: id,
      source: 'explicit',
      title: 't',
      questions: '[]',
      evidence: '[]',
      status: 'open',
      answer: '[]',
      created_at: new Date().toISOString(),
      blocks: null,
      on_deadline: null,
      answered_by: null,
      answered_from: null,
      reminders_sent: 0,
      ...extra,
    };
    return query(
      `INSERT INTO "decisions" (${COLUMNS.map((column) => `"${column}"`).join(', ')}) VALUES (${placeholders})`,
      COLUMNS.map((column) => row[column]),
    );
  };

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  it('takes every kind of the trail the domain knew, decision.answered included', async () => {
    // The kinds of the workflows came with 0042 (plan 32), and those of a workflow's answers with 0054
    // (plan 35); their own specs check them.
    const later: readonly string[] = [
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
      (kind) => !kind.startsWith('workflow.') && !later.includes(kind),
    );
    for (const [index, kind] of known.entries()) {
      await query(
        `INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
         VALUES ($1, 'auth|owner', $2, 's', 'l', now())`,
        [`01JDEC0EVENT${String(index).padStart(14, '0')}`, kind],
      );
    }

    const kinds = await query(`SELECT count(DISTINCT "kind") AS "count" FROM "audit_events"`);
    expect(Number(kinds.rows[0]?.count)).toBe(known.length);
  });

  it('refuses a status, a blocks, an onDeadline, an author or a channel it does not know', async () => {
    await insert('ok');
    const refused: readonly (readonly [Column, unknown])[] = [
      ['status', 'pending'],
      ['blocks', 'session'],
      ['on_deadline', 'later'],
      ['answered_by', 'robot'],
      ['answered_from', 'desktop'],
      ['reminders_sent', -1],
    ];
    for (const [column, value] of refused) {
      await expect(insert(`bad-${column}`, { [column]: value })).rejects.toMatchObject({
        code: '23514',
      });
    }
    await expect(insert('again', { idempotency_key: 'ok' })).rejects.toMatchObject({
      constraint: 'decisions_user_id_idempotency_key_key',
    });
  });

  it('changes nothing when it runs again — idempotência', async () => {
    const before = await query('SELECT count(*) FROM "decisions"');
    await query(readFileSync(path.join(MIGRATIONS, MIGRATION), 'utf8'));
    const after = await query('SELECT count(*) FROM "decisions"');

    expect(after.rows).toEqual(before.rows);
  });
});
