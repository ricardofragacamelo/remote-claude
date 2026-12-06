import type { Envelope } from '@remote-claude/contracts';
import {
  isDecisionAnsweredPayload,
  isDecisionFollowingPayload,
  isDecisionOpenedPayload,
  isDecisionSupersededPayload,
} from '@remote-claude/contracts';

import { wsClient } from '@/shared/api/ws';
import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
import { logger } from '@/shared/logging/logger';
import type { Decision } from '../types/decision';
import { toDecision } from './decision.service';

/** What changed in the box. */
export type DecisionChange = 'opened' | 'answered' | 'superseded';

/** What the screens hear from the live box (plan 31, B-09, D-03). */
export interface DecisionFeedListener {
  onChange(change: DecisionChange, decision: Decision): void;
  /** A frame was lost, or the socket came back: read the box again. */
  onStale(): void;
}

const EVENTS: Readonly<Record<string, DecisionChange>> = {
  'decision.opened': 'opened',
  'decision.answered': 'answered',
  'decision.superseded': 'superseded',
};

function payloadOf(frame: Envelope): { followId: string; decision: Decision } | null {
  const payload = frame.payload;
  const known =
    isDecisionOpenedPayload(payload) ||
    isDecisionAnsweredPayload(payload) ||
    isDecisionSupersededPayload(payload);

  return known ? { followId: payload.followId, decision: toDecision(payload.decision) } : null;
}

/**
 * Follows the caller's own box on the socket. There is no replay: a follow taken again — the socket
 * came back — says the box is stale, and the screen reads it by its route; a hole in the `seq` says
 * the same (S-69). Following is not watching a session: no push is silenced by it (D-26).
 *
 * @returns what stops following
 */
export function followDecisions(
  listener: DecisionFeedListener,
  transport: SubscriptionTransport = wsClient,
): () => void {
  let asked: string | null = null;
  let followId: string | null = null;
  let lastSeq = 0;
  let followedBefore = false;

  const ask = (): void => {
    followId = null;
    lastSeq = 0;
    asked = transport.issue('decision.follow', {});
    logger.debug({ op: 'decision.follow' }, 'decision box follow requested');
  };

  const acknowledged = (frame: Envelope): boolean => {
    if (
      frame.type !== 'decision.following' ||
      frame.correlationId !== asked ||
      !isDecisionFollowingPayload(frame.payload)
    ) {
      return false;
    }
    asked = null;
    followId = frame.payload.followId;
    if (followedBefore) {
      listener.onStale();
    }
    followedBefore = true;
    return true;
  };

  const changed = (frame: Envelope): void => {
    const change = EVENTS[frame.type];
    const event = change === undefined ? null : payloadOf(frame);
    if (change === undefined || event === null || event.followId !== followId) {
      return;
    }

    const seq = frame.seq ?? 0;
    const inOrder = seq === lastSeq + 1;
    lastSeq = seq;
    if (inOrder) {
      listener.onChange(change, event.decision);
    } else {
      logger.info({ op: 'decision.follow', seq }, 'decision box follow lost a frame');
      listener.onStale();
    }
  };

  const stopFrames = transport.observe((frame) => {
    if (!acknowledged(frame)) {
      changed(frame);
    }
  });

  const stopStatus = transport.onStatus((status) => {
    if (status === 'ready' && asked === null && followId === null) {
      ask();
    } else if (status !== 'ready') {
      followId = null;
      asked = null;
    }
  });

  return () => {
    if (followId !== null) {
      transport.command('decision.unfollow', { followId });
    }
    stopFrames();
    stopStatus();
  };
}
