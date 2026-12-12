import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';

import type { PermissionRequestRepository } from '@application/permission';
import type { PermissionRequest } from '@domain/permission';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { permissionRequests } from '@infra/database/schema';
import { runLogged } from '../query-logging';
import { toRow } from './permission-request.mapper';

/**
 * `permission_requests`, in PostgreSQL.
 *
 * The open write ignores a conflict on the primary key. The engine redelivers a pending tool call
 * after a transport gap with the **same** `requestId`, and that redelivery is the same question,
 * not a second one — the registry already answers it from memory, and the row must not be
 * replaced by one that would reset a settlement already recorded.
 *
 * The update is an ordinary `UPDATE`, and that is not an exception to the append-only rule: the
 * trail of what was executed is `audit_entries`, which the database itself refuses to let anybody
 * rewrite. This table records a question changing — being given more time, and then ending.
 */
@Injectable()
export class DrizzlePermissionRequestRepository implements PermissionRequestRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async open(request: PermissionRequest): Promise<void> {
    await runLogged(
      this.context.logger,
      'permission.open',
      this.context.db
        .insert(permissionRequests)
        .values(toRow(request, this.context.clock.now()))
        .onConflictDoNothing({ target: permissionRequests.id }),
    );
  }

  async update(request: PermissionRequest): Promise<void> {
    await runLogged(
      this.context.logger,
      'permission.update',
      this.context.db
        .update(permissionRequests)
        .set(toRow(request, this.context.clock.now()))
        .where(eq(permissionRequests.id, request.id)),
    );
  }

  async countWorkflowRefusals(
    sessionIds: readonly string[],
    runId: string,
    step: string,
  ): Promise<number> {
    if (sessionIds.length === 0) {
      return 0;
    }
    const rows = await runLogged(
      this.context.logger,
      'permission.countWorkflowRefusals',
      this.context.db
        .select({ count: sql<number>`count(*)::int` })
        .from(permissionRequests)
        .where(
          and(
            inArray(permissionRequests.sessionId, [...sessionIds]),
            eq(permissionRequests.via, 'workflow'),
            eq(permissionRequests.decision, 'deny'),
            sql`${permissionRequests.answeredBy} ->> 'runId' = ${runId}`,
            sql`${permissionRequests.answeredBy} ->> 'step' = ${step}`,
          ),
        ),
    );
    // `count(*)` always answers one row.
    return rows.reduce((total, row) => total + row.count, 0);
  }
}
