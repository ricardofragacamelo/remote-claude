import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzlePermissionRequestRepository } from '@adapter/outbound/persistence/permission/drizzle-permission-request.repository';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

/**
 * The refusals of a reviewer, counted from the history of requests (plan 35, B-18, S-101): what a
 * run reads back after the backend restarted in the middle of a review — the rows written, never a
 * count kept in memory.
 */
describe('the refusals of the reviewer of a run, read from the history', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  /** A plan of [session], settled with [decision] by the [step] of [runId] — or by the person. */
  const settled = (
    id: string,
    session: string,
    decision: 'allow' | 'deny',
    answeredBy: { runId: string; step: string } | null,
  ) =>
    connection.pool.query(
      `INSERT INTO "permission_requests"
         ("id", "user_id", "session_id", "tool_name", "input", "risk_hint", "status", "decision",
          "resolved_by", "via", "answered_by", "requested_at", "expires_at", "resolved_at")
       VALUES ($1, 'auth|owner', $2, 'ExitPlanMode', '{}', 'read', 'resolved', $3, 'auth|owner', $4,
               $5, now(), now(), now())`,
      [
        id,
        session,
        decision,
        answeredBy === null ? null : 'workflow',
        answeredBy === null
          ? null
          : JSON.stringify({ workflowId: 'w-1', workflowName: 'Lotes', ...answeredBy }),
      ],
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

  it('counts what the reviewer of the run refused in the sessions of the batch, after a restart — S-101', async () => {
    const reviewer = { runId: 'run-1', step: 'reviewer' };
    await settled('first', 's-1', 'deny', reviewer);
    await settled('second', 's-2', 'deny', reviewer);
    // None of these is a refusal of the reviewer of run-1 in the batch.
    await settled('approved', 's-1', 'allow', reviewer);
    await settled('by-the-person', 's-1', 'deny', null);
    await settled('another-run', 's-1', 'deny', { runId: 'run-2', step: 'reviewer' });
    await settled('the-architect', 's-1', 'deny', { runId: 'run-1', step: 'architect' });
    await settled('another-batch', 's-3', 'deny', reviewer);

    // A repository made anew, as the backend that came back up makes it.
    const restarted = new DrizzlePermissionRequestRepository(aPersistenceContext(connection.db));

    expect(await restarted.countWorkflowRefusals(['s-1', 's-2'], 'run-1', 'reviewer')).toBe(2);
    expect(await restarted.countWorkflowRefusals(['s-1'], 'run-1', 'reviewer')).toBe(1);
    expect(await restarted.countWorkflowRefusals([], 'run-1', 'reviewer')).toBe(0);
  });
});
