import type { INestApplication } from '@nestjs/common';

import { USAGE_REPOSITORY } from '@application/usage';
import type { UsageRepository } from '@application/usage';
import type { Database } from '@infra/database/connection';
import { aTurn, usd } from './usage-fixtures';

/**
 * Runs [work] while `audit_events` refuses every insert — a real refusal of the database, so a
 * change of a budget whose trail cannot be written is seen failing end to end (plan 16, S-98).
 */
export async function refusingTrail<T>(db: Database, work: () => PromiseLike<T>): Promise<T> {
  await db.execute(`
    CREATE OR REPLACE FUNCTION refuse_budget_trail() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'the trail is unavailable';
    END $$ LANGUAGE plpgsql`);
  await db.execute(
    'CREATE TRIGGER refuse_budget_trail BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION refuse_budget_trail()',
  );

  try {
    return await work();
  } finally {
    await db.execute('DROP TRIGGER refuse_budget_trail ON audit_events');
    await db.execute('DROP FUNCTION refuse_budget_trail()');
  }
}

/**
 * Records a turn of [userId], completed now, of [cost] dollars — its one model costing the same —
 * through the application's own repository: what a budget then counts as spent.
 */
export async function recordSpend(
  app: INestApplication,
  turnId: string,
  userId: string,
  cost: string,
): Promise<void> {
  await app.get<UsageRepository>(USAGE_REPOSITORY).record(
    aTurn({
      turnId,
      userId,
      completedAt: new Date(),
      cost: usd(cost),
      models: aTurn().models.map((model) => ({ ...model, cost: usd(cost) })),
    }),
  );
}
