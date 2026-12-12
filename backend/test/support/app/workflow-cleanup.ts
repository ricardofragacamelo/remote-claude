import { sql } from 'drizzle-orm';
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
