import { Injectable } from '@nestjs/common';

import type { LiveSession } from '@application/session';
import { NO_LINK } from '@domain/audit';
import type { AuditLink } from '@domain/audit';
import type { UserId } from '@domain/auth';
import type { SessionId } from '@domain/session';

/**
 * How many invocations still waiting on an outcome are remembered, at most. One that never gets an
 * outcome — denied, or its session crashed — would otherwise stay for ever; the oldest go first.
 */
export const REMEMBERED_INVOCATIONS = 5_000;

/** Who an invocation belongs to and where it was born, kept from its hook to its outcome. */
export interface PendingInvocation {
  readonly userId: UserId;
  readonly link: AuditLink;
}

/**
 * The invocations the trail recorded and that have not ended yet, in memory (plan 14, B-08).
 *
 * The owner of a session that closed between the tool and its outcome is the one its `recorded` line
 * has — never `unknown` (S-18) — and it is known here without reading the trail, which nothing that
 * writes to it may do. A restart forgets them, and that costs nothing: no outcome of a tool started
 * before the restart can arrive after it.
 */
@Injectable()
export class PendingInvocations {
  private readonly pending = new Map<string, PendingInvocation>();

  remember(sessionId: SessionId, toolUseId: string, invocation: PendingInvocation): void {
    this.pending.set(keyOf(sessionId, toolUseId), invocation);

    // The oldest goes first: a Map keeps the order its keys were set in.
    for (const oldest of this.pending.keys()) {
      if (this.pending.size <= REMEMBERED_INVOCATIONS) {
        break;
      }
      this.pending.delete(oldest);
    }
  }

  /** The invocation, taken: an outcome is reported once. `null` when it was never remembered. */
  take(sessionId: SessionId, toolUseId: string): PendingInvocation | null {
    const key = keyOf(sessionId, toolUseId);
    const found = this.pending.get(key) ?? null;
    this.pending.delete(key);
    return found;
  }
}

/** Where a line of a live session was born — the folder, the conversation and the turn (D-04). */
export function linkOf(live: LiveSession | null, promptId: string | null): AuditLink {
  if (live === null) {
    return { ...NO_LINK, promptId };
  }

  return {
    workspacePath: live.session.workspace.value,
    engine: live.conversation.ref.engine.value,
    conversationId: live.conversation.ref.id,
    promptId,
  };
}

function keyOf(sessionId: SessionId, toolUseId: string): string {
  return `${sessionId.value} ${toolUseId}`;
}
