import { json, Router } from 'express';
import type { Request, Response } from 'express';
import type { INestApplication } from '@nestjs/common';
import type pg from 'pg';

import { DATABASE_POOL } from '@infra/database/database.tokens';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** Where the suite makes a scheduled time come due — on the scripted entry point only. */
export const SCHEDULES_DOOR_PATH = '/e2e/schedules';

/**
 * A time come due a second ago, the job's own `last_evaluated_at` kept: it fires at the next pass.
 * In milliseconds, as the product writes every time: the job moves the row by an `UPDATE` that names
 * the `next_fire_at` it read as a `Date`, and a time in microseconds would never match it (D-62).
 */
const DUE = `UPDATE "workflow_schedules"
  SET "next_fire_at" = date_trunc('milliseconds', now() - interval '1 second')
  WHERE "workflow_id" = $1
  RETURNING "next_fire_at"`;

/**
 * The same, with the row unlooked-at for an hour — more than three passes and a minute: the backend
 * was off when the time passed, and the next pass skips and records it (D-45).
 */
const MISSED = `UPDATE "workflow_schedules"
  SET "next_fire_at" = date_trunc('milliseconds', now() - interval '1 second'),
      "last_evaluated_at" = date_trunc('milliseconds', now() - interval '1 hour')
  WHERE "workflow_id" = $1
  RETURNING "next_fire_at"`;

/**
 * The helper of D-18 (plan 37, B-18): a scheduled time made to come due **without waiting for the
 * clock** and without a branch of test in the product — the row of `workflow_schedules` written in the
 * past, and the job, at the stack's short `RC_WORKFLOW_SCHEDULE_TICK_MS`, finds it as it would find
 * one the clock brought.
 *
 * - `POST /:workflowId/due` — `{ missed?: boolean }`: `200` with `{ firedAt }`, the instant written
 *   (the run it fires carries it in `trigger.data.firedAt`); `404` when the workflow has no active
 *   schedule.
 *
 * A door of the scripted backend, and not a query of each suite, because the emulator never reaches
 * the database: the browser's specs and the app's write the row through the same statement.
 */
export function schedulesDoor(app: INestApplication): Router {
  const pool = app.get<pg.Pool>(DATABASE_POOL);
  const logger = app.get<Logger>(LOGGER);
  const router = Router();
  router.use(json());

  router.post('/:workflowId/due', async (request: Request, response: Response) => {
    const workflowId = String(request.params['workflowId']);
    const missed = (request.body as { missed?: unknown }).missed === true;
    const written = await pool.query<{ next_fire_at: Date }>(missed ? MISSED : DUE, [workflowId]);
    const row = written.rows[0];
    logger.debug(
      { op: 'e2e.scheduleDue', layer: 'adapter', workflowId, missed, found: row !== undefined },
      'e2e door made a scheduled time come due',
    );
    if (row === undefined) {
      response.status(404).json({ problem: 'no active schedule', workflowId });
      return;
    }
    response.json({ firedAt: row.next_fire_at.toISOString() });
  });

  return router;
}
