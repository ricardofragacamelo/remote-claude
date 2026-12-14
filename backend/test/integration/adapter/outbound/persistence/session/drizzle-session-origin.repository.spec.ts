import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleSessionOriginRepository } from '@adapter/outbound/persistence/session/drizzle-session-origin.repository';
import type { SessionOrigin } from '@application/session';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { ConversationRef } from '@domain/engine';
import { WorkspacePath } from '@domain/workspace';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { conversationId } from '../../../../../support/builders/transcript.builder';

const owner = UserId.create('auth|owner');
const stranger = UserId.create('auth|stranger');

/** A provenance record, with what a test does not care about defaulted. */
const origin = (n: number, openedBy = owner): SessionOrigin => ({
  conversation: ConversationRef.create('claude', conversationId(n)),
  sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
  openedBy,
  workspace: WorkspacePath.create('/srv/projects/app'),
  openedAt: new Date('2026-09-25T10:00:00.000Z'),
});

/**
 * `session_origins`, against a real PostgreSQL — plan 04, F0.
 *
 * What is proved is what the fake cannot be trusted with: that a second record of the same
 * conversation keeps the first owner, and that "which of these are ours" answers exactly the ids
 * asked about.
 */
describe('DrizzleSessionOriginRepository', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let log: RecordingLogger;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  afterEach(async () => {
    await connection.db.execute(sql`TRUNCATE TABLE "session_origins"`);
  });

  const build = (): DrizzleSessionOriginRepository => {
    log = new RecordingLogger();
    return new DrizzleSessionOriginRepository(
      aPersistenceContext(connection.db, { logger: log.logger }),
    );
  };

  it('answers who opened each conversation it holds, and nothing for the others', async () => {
    const repository = build();
    await repository.record(origin(1));
    await repository.record(origin(2, stranger));

    const openers = await repository.openersOf([
      ConversationRef.create('claude', conversationId(1)),
      ConversationRef.create('claude', conversationId(2)),
      ConversationRef.create('claude', conversationId(3)),
    ]);

    expect([...openers.entries()].map(([id, user]) => [id, user.value]).sort()).toEqual([
      [`claude:${conversationId(1)}`, 'auth|owner'],
      [`claude:${conversationId(2)}`, 'auth|stranger'],
    ]);
  });

  it('writes the engine and the id of the conversation — plan 28, B-11', async () => {
    await build().record(origin(4));

    const rows = await connection.db.execute<{
      engine: string;
      conversation_id: string;
    }>(
      sql`SELECT "engine", "conversation_id" FROM "session_origins"
          WHERE "conversation_id" = ${conversationId(4)}`,
    );

    expect(rows.rows).toEqual([{ engine: 'claude', conversation_id: conversationId(4) }]);
  });

  it('answers by engine: the same id under another engine is another conversation', async () => {
    const repository = build();
    await repository.record(origin(5));

    const openers = await repository.openersOf([
      ConversationRef.create('codex', conversationId(5)),
    ]);

    expect(openers.size).toBe(0);
  });

  it('keeps the first owner when the same conversation is recorded twice', async () => {
    const repository = build();
    await repository.record(origin(1));
    await repository.record(origin(1, stranger));

    const rows = await connection.db.execute<{ user_id: string }>(
      sql`SELECT "user_id" FROM "session_origins"`,
    );

    expect(rows.rows).toEqual([{ user_id: 'auth|owner' }]);
  });

  it('writes provenance and nothing else: no summary, no message, no line of the transcript', async () => {
    await build().record(origin(1));

    const columns = await connection.db.execute<{ column_name: string }>(
      sql`SELECT column_name FROM information_schema.columns
          WHERE table_name = 'session_origins' ORDER BY ordinal_position`,
    );

    expect(columns.rows.map((row) => row.column_name)).toEqual([
      'session_id',
      'user_id',
      'workspace_path',
      'opened_at',
      // The conversation as plan 28 names it (engine, conversation_id) — the primary key.
      'engine',
      'conversation_id',
      // Who opened it — a person or a run of a workflow — and how deep the chain is (plan 32, B-16).
      'origin_kind',
      'workflow_run_id',
      'item_index',
      'depth',
    ]);
  });

  it('writes who opened the session: a run of a workflow, its batch and depth — plan 32, S-71', async () => {
    await build().record({
      ...origin(41),
      startedBy: { kind: 'workflow', runId: 'run-9', item: 3, depth: 2 },
    });
    await build().record(origin(42));

    const rows = await connection.db.execute<{
      conversation_id: string;
      origin_kind: string;
      workflow_run_id: string | null;
      item_index: number | null;
      depth: number;
    }>(
      sql`SELECT conversation_id, origin_kind, workflow_run_id, item_index, depth FROM session_origins
          WHERE conversation_id IN (${conversationId(41)}, ${conversationId(42)}) ORDER BY conversation_id`,
    );

    expect(rows.rows).toEqual([
      {
        conversation_id: conversationId(41),
        origin_kind: 'workflow',
        workflow_run_id: 'run-9',
        item_index: 3,
        depth: 2,
      },
      {
        conversation_id: conversationId(42),
        origin_kind: 'human',
        workflow_run_id: null,
        item_index: null,
        depth: 0,
      },
    ]);
  });

  it('writes the session of the assistant as its kind only — plan 38, D-16', async () => {
    await build().record({ ...origin(44), startedBy: { kind: 'builder', workflowId: 'W1' } });

    const rows = await connection.db.execute<{
      origin_kind: string;
      workflow_run_id: null;
      depth: number;
    }>(
      sql`SELECT origin_kind, workflow_run_id, depth FROM session_origins
          WHERE conversation_id = ${conversationId(44)}`,
    );

    expect(rows.rows).toEqual([{ origin_kind: 'builder', workflow_run_id: null, depth: 0 }]);
  });

  it('reads a row written before the origin existed as a person’s — plan 32, S-73', async () => {
    await connection.db.execute(
      sql`INSERT INTO session_origins (engine, conversation_id, session_id, user_id, workspace_path, opened_at)
          VALUES ('claude', ${conversationId(43)}, 's', 'auth|owner', '/srv', now())`,
    );

    const [row] = (
      await connection.db.execute<{ origin_kind: string; depth: number }>(
        sql`SELECT origin_kind, depth FROM session_origins WHERE conversation_id = ${conversationId(43)}`,
      )
    ).rows;
    expect(row).toEqual({ origin_kind: 'human', depth: 0 });
  });

  it('asks the database nothing when asked about nothing', async () => {
    const repository = build();

    expect((await repository.openersOf([])).size).toBe(0);
    expect(log.withOp('db.query')).toEqual([]);
  });

  it('logs the parameterised query, never the values', async () => {
    const repository = build();
    await repository.record(origin(1));

    expect(log.withOp('db.query')[0]).toMatchObject({ operation: 'sessionOrigin.record' });
    expect(JSON.stringify(log.lines)).not.toContain('auth|owner');
  });
});
