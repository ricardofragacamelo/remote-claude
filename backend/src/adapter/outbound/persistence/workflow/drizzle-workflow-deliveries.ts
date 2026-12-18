import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';

import type {
  DeliveryChannel,
  DeliveryEnd,
  DeliveryKey,
  DeliveryStatus,
  NewDelivery,
  StoredDelivery,
  WorkflowDeliveries,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { workflowDeliveries } from '@infra/database/schema';
import { runLogged } from '../query-logging';

type Row = typeof workflowDeliveries.$inferSelect;

function deliveryOf(row: Row): StoredDelivery {
  return {
    id: row.id,
    key: {
      runId: row.runId,
      item: row.item,
      step: row.step,
      visit: row.visit,
      channel: row.channel as DeliveryChannel,
    },
    reference: row.reference,
    status: row.status as DeliveryStatus,
    outcome: row.outcome,
    attempts: row.attempts,
    resendCount: row.resendCount,
    claimedBy: row.claimedBy,
    answer: row.answer ?? null,
  };
}

/** The row of [key] — `item` compared as "not distinct", so a step outside a loop has one too. */
function keyCondition(key: DeliveryKey): SQL {
  const table = workflowDeliveries;
  return and(
    eq(table.runId, key.runId),
    key.item === null ? isNull(table.item) : eq(table.item, key.item),
    eq(table.step, key.step),
    eq(table.visit, key.visit),
    eq(table.channel, key.channel),
  ) as SQL;
}

/**
 * `workflow_deliveries`, in PostgreSQL (plan 37, B-06, migration `0057`): one row per run, batch,
 * step, visit and channel. Each change of state is one statement whose `WHERE` names the state it
 * leaves — two processes never both take a delivery (S-31, S-127). No subject, body or address of a
 * mail; the answer of a webhook, once sent (migration `0058`, D-39).
 */
@Injectable()
export class DrizzleWorkflowDeliveries implements WorkflowDeliveries {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async begin(
    delivery: NewDelivery,
  ): Promise<{ readonly created: boolean; readonly delivery: StoredDelivery }> {
    const inserted = await runLogged(
      this.context.logger,
      'workflowDeliveries.begin',
      this.context.db
        .insert(workflowDeliveries)
        .values({
          id: delivery.id,
          ...delivery.key,
          reference: delivery.reference,
          status: 'sending',
          claimedBy: delivery.claimedBy,
          createdAt: delivery.at,
          updatedAt: delivery.at,
        })
        .onConflictDoNothing()
        .returning(),
    );
    const created = inserted[0];
    if (created !== undefined) {
      return { created: true, delivery: deliveryOf(created) };
    }
    const found = await runLogged(
      this.context.logger,
      'workflowDeliveries.byKey',
      this.context.db.select().from(workflowDeliveries).where(keyCondition(delivery.key)),
    );
    return { created: false, delivery: deliveryOf(found[0] as Row) };
  }

  async reopen(id: string, claimedBy: string, at: Date): Promise<boolean> {
    return this.move('workflowDeliveries.reopen', id, eq(workflowDeliveries.status, 'failed'), {
      status: 'sending',
      outcome: null,
      resendCount: 0,
      claimedBy,
      updatedAt: at,
    });
  }

  async claimResend(id: string, claimedBy: string, at: Date): Promise<boolean> {
    return this.move(
      'workflowDeliveries.claimResend',
      id,
      and(eq(workflowDeliveries.status, 'sending'), eq(workflowDeliveries.resendCount, 0)) as SQL,
      { resendCount: 1, claimedBy, updatedAt: at },
    );
  }

  async finish(id: string, end: DeliveryEnd): Promise<void> {
    const { status, outcome, attempts, at } = end;
    const query = this.context.db
      .update(workflowDeliveries)
      .set({
        status,
        outcome,
        attempts: sql`GREATEST(${workflowDeliveries.attempts}, ${attempts})`,
        updatedAt: at,
        ...(end.answer === undefined ? {} : { answer: end.answer }),
      })
      .where(eq(workflowDeliveries.id, id));
    await runLogged(this.context.logger, 'workflowDeliveries.finish', query);
  }

  async read(id: string): Promise<StoredDelivery | null> {
    const rows = await runLogged(
      this.context.logger,
      'workflowDeliveries.read',
      this.context.db.select().from(workflowDeliveries).where(eq(workflowDeliveries.id, id)),
    );
    const row = rows[0];
    return row === undefined ? null : deliveryOf(row);
  }

  /** [id] moved by [change] when it is in the state [from] names — whether it was. */
  private async move(
    op: string,
    id: string,
    from: SQL,
    change: Partial<typeof workflowDeliveries.$inferInsert>,
  ): Promise<boolean> {
    const query = this.context.db
      .update(workflowDeliveries)
      .set(change)
      .where(and(eq(workflowDeliveries.id, id), from))
      .returning({ id: workflowDeliveries.id });
    return (await runLogged(this.context.logger, op, query)).length > 0;
  }
}
