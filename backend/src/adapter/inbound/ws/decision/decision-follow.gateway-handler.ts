import { z } from 'zod';

import type {
  DecisionChange,
  DecisionFollowSink,
  DecisionView,
  FollowDecisionsUseCase,
} from '@application/decision';
import type { Logger } from '@shared/logging/logger';
import { RateLimitedError } from '@shared/errors/rate-limited.error';
import { toDecisionPayload } from '../../decision.payload';
import type { ContractCommandHandler } from '../contract-command.gateway-handler';
import { payloadOf } from '../frame-payload';
import { NumberedStream } from '../numbered-stream';
import type { LoggedStreamTransport } from '../numbered-stream';
import { unfollowHandler, unfollowPayload } from '../unfollow.gateway-handler';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';

/** The payloads of the `decision.*` commands, as the contract declares them. */
export const decisionFollowSchemas = {
  unfollow: unfollowPayload,
  follow: z.object({}).strict(),
};

/** The transport every follow of the box shares — and the log it writes to. */
export type DecisionFollowTransport = LoggedStreamTransport;

/** How many follows of the box one connection holds at once (plan 31, B-09). */
export const DECISION_FOLLOWS_PER_CONNECTION = 4;

/**
 * One follow of the box on one socket, with its own `seq`. The whole decision travels — the connection
 * is authenticated and is its owner's — and the log says the follow, the id and the state, never a
 * word of what it asks.
 */
export class SocketDecisionFollowSink implements DecisionFollowSink {
  private readonly stream: NumberedStream;

  constructor(
    private readonly connectionId: string,
    private readonly transport: DecisionFollowTransport,
  ) {
    this.stream = new NumberedStream(connectionId, transport);
  }

  send(followId: string, change: DecisionChange, decision: DecisionView): void {
    const seq = this.stream.send(`decision.${change}`, {
      followId,
      decision: toDecisionPayload(decision),
    });

    this.transport.logger.debug(
      {
        op: 'decision.follow',
        layer: 'adapter',
        connectionId: this.connectionId,
        followId,
        seq,
        change,
        decisionId: decision.id,
        status: decision.status,
      },
      'decision sent to a follow',
    );
  }
}

/**
 * `decision.follow` (plan 31, B-09, D-03): follows the caller's own box. The subscription is the
 * caller's by the token of the socket — no frame names another person's box (S-52). There is no
 * replay: the client read the box by its route, and hears from now on.
 */
export class DecisionFollowHandler implements WsCommandHandler {
  readonly type = 'decision.follow';

  constructor(
    private readonly follower: FollowDecisionsUseCase,
    private readonly transport: DecisionFollowTransport,
  ) {}

  handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    payloadOf(context.frame, decisionFollowSchemas.follow);

    if (this.follower.followedBy(context.connectionId) >= DECISION_FOLLOWS_PER_CONNECTION) {
      throw new RateLimitedError('decisionFollow', DECISION_FOLLOWS_PER_CONNECTION, 1);
    }

    const followId = this.follower.follow(
      context.connectionId,
      context.userId,
      new SocketDecisionFollowSink(context.connectionId, this.transport),
    );

    this.transport.logger.debug(
      {
        op: 'decision.follow',
        layer: 'adapter',
        connectionId: context.connectionId,
        followId,
        subscriptions: this.follower.count,
      },
      'decision box followed',
    );

    return Promise.resolve({
      ack: { type: 'decision.following', payload: { followId } },
      then: [],
      // Nothing to fan out: what happens from now on reaches the follow on its own.
      publish: () => undefined,
    });
  }
}

/** `decision.unfollow`: idempotent, as every unfollow of the protocol. */
export function decisionUnfollowHandler(
  follower: FollowDecisionsUseCase,
  logger: Logger,
): ContractCommandHandler<z.infer<typeof decisionFollowSchemas.unfollow>> {
  return unfollowHandler('decision.unfollow', follower, {
    logger,
    op: 'decision.follow',
    message: 'decision box unfollowed',
    counts: () => ({ subscriptions: follower.count }),
  });
}
