import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, or } from 'drizzle-orm';

import type { SessionOrigin, SessionOriginRepository } from '@application/session';
import { UserId } from '@domain/auth';
import type { ConversationRef } from '@domain/engine';
import { HUMAN_STARTER } from '@domain/session';
import type { SessionStarter } from '@domain/session';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { sessionOrigins } from '@infra/database/schema';
import { runLogged } from '../query-logging';

/**
 * `session_origins`, in PostgreSQL.
 *
 * Two operations and no business rule: write the provenance once, and say which of a set of
 * conversations it covers. What "ours" means for a caller is decided in `domain/transcript`.
 */
@Injectable()
export class DrizzleSessionOriginRepository implements SessionOriginRepository {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async record(origin: SessionOrigin): Promise<void> {
    // The first record stands. The id is minted by us, so a conflict is a retry of the same
    // opening, and rewriting the owner of a conversation is not something a retry should do.
    await runLogged(
      this.context.logger,
      'sessionOrigin.record',
      this.context.db
        .insert(sessionOrigins)
        .values({
          engine: origin.conversation.engine.value,
          conversationId: origin.conversation.id,
          sessionId: origin.sessionId.value,
          userId: origin.openedBy.value,
          workspacePath: origin.workspace.value,
          openedAt: origin.openedAt,
          ...starterColumns(origin.startedBy ?? HUMAN_STARTER),
        })
        .onConflictDoNothing({ target: [sessionOrigins.engine, sessionOrigins.conversationId] }),
    );
  }

  async openersOf(ids: readonly ConversationRef[]): Promise<ReadonlyMap<string, UserId>> {
    // An empty `IN ()` is not SQL, and asking the database about nothing is a round trip for
    // nothing: a workspace with no conversation is the common case of a fresh installation.
    if (ids.length === 0) {
      return new Map();
    }

    const rows = await runLogged(
      this.context.logger,
      'sessionOrigin.openersOf',
      this.context.db
        .select({
          engine: sessionOrigins.engine,
          conversationId: sessionOrigins.conversationId,
          userId: sessionOrigins.userId,
        })
        .from(sessionOrigins)
        .where(or(...byEngine(ids))),
    );

    return new Map(
      rows.map((row) => [`${row.engine}:${row.conversationId}`, UserId.create(row.userId)]),
    );
  }
}

/** One condition per engine: its conversations among [ids]. */
function byEngine(ids: readonly ConversationRef[]) {
  const grouped = new Map<string, string[]>();
  for (const id of ids) {
    grouped.set(id.engine.value, [...(grouped.get(id.engine.value) ?? []), id.id]);
  }
  return [...grouped].map(([engine, conversations]) =>
    and(eq(sessionOrigins.engine, engine), inArray(sessionOrigins.conversationId, conversations)),
  );
}

/** Who opened the session, as the columns of plan 32 keep it (B-16). */
function starterColumns(starter: SessionStarter) {
  return starter.kind === 'workflow'
    ? {
        originKind: 'workflow',
        workflowRunId: starter.runId,
        itemIndex: starter.item,
        depth: starter.depth,
      }
    : // A person's, or the assistant's — the kind only (plan 38, D-16).
      { originKind: starter.kind, workflowRunId: null, itemIndex: null, depth: 0 };
}
