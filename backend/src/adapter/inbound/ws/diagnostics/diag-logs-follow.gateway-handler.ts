import { z } from 'zod';

import type { FollowLogsUseCase } from '@application/diagnostics';
import type { Logger } from '@shared/logging/logger';
import { logFilterSchema, toLogFilter } from '../../log-filter.payload';
import type { ContractCommandHandler } from '../contract-command.gateway-handler';
import { payloadOf } from '../frame-payload';
import { unfollowHandler, unfollowPayload } from '../unfollow.gateway-handler';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';
import type { SocketLogFollowSinks } from './socket-log-follow.sinks';

/** The payloads of the `diag.logs.*` commands, as the contract declares them. */
export const diagLogsSchemas = {
  follow: z.object({
    filter: logFilterSchema.optional(),
    afterCursor: z.string().min(1).max(64).optional(),
  }),
  unfollow: unfollowPayload,
};

/**
 * `diag.logs.follow` — the backend's log, live, for an operator (plan 18, B-36, D-04).
 *
 * Everything that refuses runs **before** the ack: the filter, the operator, the cursor and the
 * ceilings — an `error` frame, and not one line reaches a caller who may not read them (S-126). The
 * ack is its own, `diag.logs.following`, naming the follow; the follow starts delivering only once
 * the gateway has sent it, its first batch being everything after the cursor (S-125).
 */
export class DiagLogsFollowHandler implements WsCommandHandler {
  readonly type = 'diag.logs.follow';

  constructor(
    private readonly follower: FollowLogsUseCase,
    private readonly sinks: SocketLogFollowSinks,
    private readonly logger: Logger,
  ) {}

  // `async`: a refusal reaches the gateway as a rejection, like every handler's.
  async handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    const command = payloadOf(context.frame, diagLogsSchemas.follow);
    const following = this.follower.follow({
      connectionId: context.connectionId,
      userId: context.userId,
      filter: toLogFilter(command.filter ?? {}),
      afterCursor: command.afterCursor ?? null,
      sink: this.sinks.open(context.connectionId),
    });

    // Metadata only: the filter's search text is the reader's, and may be what they look for.
    this.logger.debug(
      {
        op: 'diag.logs.follow',
        layer: 'adapter',
        connectionId: context.connectionId,
        followId: following.followId,
        afterCursor: command.afterCursor ?? null,
        subscriptions: this.follower.subscriptions,
      },
      'log followed',
    );

    return {
      ack: { type: 'diag.logs.following', payload: { followId: following.followId } },
      then: [],
      publish: () => {
        following.start();
      },
    };
  }
}

/**
 * `diag.logs.unfollow` — idempotent: a follow that already ended, or was never this socket's, is
 * acknowledged all the same (S-128).
 */
export function diagLogsUnfollowHandler(
  follower: FollowLogsUseCase,
  logger: Logger,
): ContractCommandHandler<z.infer<typeof diagLogsSchemas.unfollow>> {
  return unfollowHandler('diag.logs.unfollow', follower, {
    logger,
    op: 'diag.logs.follow',
    message: 'log unfollowed',
    counts: () => ({ subscriptions: follower.subscriptions }),
  });
}
