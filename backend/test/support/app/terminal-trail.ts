import type { Pool } from 'pg';

import { DATABASE_POOL } from '@infra/database/database.tokens';
import type { TestApp } from './test-app';

/** One row of the terminal's trail, as the database holds it. */
export interface TerminalTrailRow {
  readonly kind: string;
  readonly user_id: string;
  readonly subject_id: string;
  readonly subject_label: string;
  readonly details: Record<string, unknown> | null;
}

/** Every `terminal.*` row of `audit_events`, in order — of one terminal, or of all. */
export async function terminalTrail(
  harness: TestApp,
  terminalId?: string,
): Promise<TerminalTrailRow[]> {
  const pool = harness.app.get<Pool>(DATABASE_POOL);
  const result = await pool.query<TerminalTrailRow>(
    `SELECT kind, user_id, subject_id, subject_label, details FROM audit_events
      WHERE kind LIKE 'terminal.%' AND ($1::text IS NULL OR subject_id = $1) ORDER BY seq`,
    [terminalId ?? null],
  );
  return result.rows;
}

/** Every row of `audit_events`, whole, as text — what a "nothing typed is in the trail" check searches. */
export async function wholeTrailText(harness: TestApp): Promise<string> {
  const pool = harness.app.get<Pool>(DATABASE_POOL);
  const result = await pool.query('SELECT row_to_json(e)::text AS line FROM audit_events e');
  return result.rows.map((row: { line: string }) => row.line).join('\n');
}

/** Polls until the terminal's trail has `kind`, or gives up after `timeoutMs`. */
export async function untilTrail(
  harness: TestApp,
  terminalId: string,
  kind: string,
  timeoutMs = 5_000,
): Promise<TerminalTrailRow> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const row = (await terminalTrail(harness, terminalId)).find((each) => each.kind === kind);
    if (row !== undefined) {
      return row;
    }
    if (Date.now() > deadline) {
      throw new Error(`no ${kind} in the trail of ${terminalId}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
