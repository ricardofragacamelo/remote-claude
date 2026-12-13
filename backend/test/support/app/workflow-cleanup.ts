import { sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import request from 'supertest';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import type { TestApp } from './test-app';

/**
 * Deletes every workflow through the API, so the application forgets the ones it keeps in memory —
 * the workflows that answer requests (plan 35) — as well: a `TRUNCATE` alone empties the table and
 * leaves the next test with a conflict between its workflow and the last test's.
 */
export async function deleteWorkflows(harness: TestApp, token: string): Promise<void> {
  const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
  const rows = (await db.execute<{ id: string }>(sql`SELECT id FROM workflows`)).rows;
  for (const { id } of rows) {
    await request(harness.app.getHttpServer())
      .delete(`/workflows/${id}`)
      .set({ authorization: `Bearer ${token}` });
  }
}

/**
 * Empties the tables [statement] names. The `TRUNCATE` takes every table at once, while what the
 * last test left in flight — a run finishing, a listener reading — may hold one of them and wait
 * for another: PostgreSQL breaks that deadlock by refusing one side, and the emptying is tried
 * again (40P01), up to three times.
 */
export async function truncated(harness: TestApp, statement: SQL, attempt = 1): Promise<void> {
  try {
    await harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db.execute(statement);
  } catch (error) {
    const code = (error as { cause?: { code?: string } }).cause?.code;
    if (code !== '40P01' || attempt >= 3) {
      throw error;
    }
    await truncated(harness, statement, attempt + 1);
  }
}
