import type { Envelope } from '@remote-claude/contracts';
import {
  isDecisionAnsweredPayload,
  isDecisionFollowingPayload,
  isDecisionOpenedPayload,
  isDecisionSupersededPayload,
} from '@remote-claude/contracts';

import { wsClient } from '@/shared/api/ws';
import { openNumberedStream } from '@/shared/api/numbered-stream';
import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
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
  return openNumberedStream(
    {
      open: 'decision.follow',
      close: 'decision.unfollow',
      idField: 'followId',
      acknowledgement: (frame) =>
        frame.type === 'decision.following' && isDecisionFollowingPayload(frame.payload)
          ? frame.payload.followId
          : null,
      eventOf: (frame) =>
        EVENTS[frame.type] === undefined ? null : (payloadOf(frame)?.followId ?? null),
      onEvent: (frame) => {
        // Only a frame `eventOf` read as one of the box's gets here.
        const event = payloadOf(frame) as { decision: Decision };
        listener.onChange(EVENTS[frame.type] as DecisionChange, event.decision);
      },
      onStale: () => {
        listener.onStale();
      },
    },
    transport,
  );
}
