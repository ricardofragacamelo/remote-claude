import type { Envelope } from '@remote-claude/contracts';
import {
  isAuditAppendedPayload,
  isAuditFollowingPayload,
  isAuditResetPayload,
} from '@remote-claude/contracts';

import { wsClient } from '@/shared/api/ws';
import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
import { logger } from '@/shared/logging/logger';

/** That lines were written to the trail: how many open an invocation, and whether any changed one. */
export interface AuditArrival {
  readonly added: number;
  readonly updated: number;
  /** The head after these lines — where a follow that starts again goes on from. */
  readonly head: string;
}

/** What the screen hears from the live trail (plan 14, B-24, D-12). */
export interface AuditFollowListener {
  onArrival(arrival: AuditArrival): void;
  /** More was written than a follow sends again, or a frame was lost: read the list anew. */
  onStale(): void;
}

/**
 * Follows the caller's own trail on the socket, from the head of the page on screen. A reconnection
 * follows again from the last head heard — nothing lost, nothing twice (S-161); a hole in the `seq`
 * or a `reset` says the list is stale. Only notices arrive: the screen reads the lines by the list's
 * route (S-160).
 *
 * @returns what stops following
 */
export function followAudit(
  head: string,
  listener: AuditFollowListener,
  transport: SubscriptionTransport = wsClient,
): () => void {
  let after = head;
  let asked: string | null = null;
  let followId: string | null = null;
  let lastSeq = 0;
  let stopped = false;

  const ask = (): void => {
    followId = null;
    lastSeq = 0;
    asked = transport.issue('audit.follow', { after });
    logger.debug({ op: 'audit.follow', after }, 'trail follow requested');
  };

  const stale = (why: string): void => {
    logger.info({ op: 'audit.follow', why }, 'trail follow is stale');
    if (followId !== null) {
      transport.command('audit.unfollow', { followId });
    }
    followId = null;
    stopped = true;
    listener.onStale();
  };

  const ours = (frame: Envelope, id: string): boolean => {
    if (id !== followId) {
      return false;
    }
    const seq = frame.seq ?? 0;
    if (seq !== lastSeq + 1) {
      if (seq > lastSeq + 1) {
        stale('lost');
      }
      return false;
    }
    lastSeq = seq;
    return true;
  };

  const stopFrames = transport.observe((frame) => {
    const payload = frame.payload;
    if (
      frame.type === 'audit.following' &&
      frame.correlationId === asked &&
      isAuditFollowingPayload(payload)
    ) {
      asked = null;
      followId = payload.followId;
    } else if (
      frame.type === 'audit.appended' &&
      isAuditAppendedPayload(payload) &&
      ours(frame, payload.followId)
    ) {
      after = payload.head;
      listener.onArrival({
        added: payload.notices.filter((notice) => notice.change === 'new').length,
        updated: payload.notices.filter((notice) => notice.change === 'updated').length,
        head: payload.head,
      });
    } else if (
      frame.type === 'audit.reset' &&
      isAuditResetPayload(payload) &&
      ours(frame, payload.followId)
    ) {
      stale('reset');
    }
  });

  const stopStatus = transport.onStatus((status) => {
    if (status === 'ready' && !stopped && asked === null && followId === null) {
      ask();
    } else if (status !== 'ready') {
      // A follow dies with its socket; the next one asks from the last head heard.
      followId = null;
      asked = null;
    }
  });

  return () => {
    if (followId !== null) {
      transport.command('audit.unfollow', { followId });
    }
    stopped = true;
    stopFrames();
    stopStatus();
  };
}
