import { z } from 'zod';

import type { Logger } from '@shared/logging/logger';
import { ContractCommandHandler } from './contract-command.gateway-handler';
import type { WsCommandContext } from './ws-command';

/** The payload of every `*.unfollow` of the contract: the subscription, as its ack named it. */
export const unfollowPayload = z.object({ followId: z.string().min(1).max(128) });

/** What a stream of subscriptions offers an unfollow — the transcript's and the log's alike. */
export interface Unfollowable {
  /** Whether the subscription was the connection's and is gone now. */
  unfollow(connectionId: string, followId: string): boolean;
}

/** How an unfollow is logged: under which `op`, with what the stream says of itself. */
export interface UnfollowLog {
  readonly logger: Logger;
  readonly op: string;
  readonly message: string;
  /** What the stream counts after the unfollow — never a word of what it carried. */
  readonly counts: () => Readonly<Record<string, number>>;
}

/**
 * A `*.unfollow` — idempotent: a subscription that already ended, or was never this connection's,
 * is acknowledged all the same (plan 22, S-66; plan 18, S-128).
 */
export function unfollowHandler(
  type: string,
  stream: Unfollowable,
  log: UnfollowLog,
): ContractCommandHandler<z.infer<typeof unfollowPayload>> {
  return new ContractCommandHandler(type, unfollowPayload, (command, context: WsCommandContext) => {
    const known = stream.unfollow(context.connectionId, command.followId);

    log.logger.debug(
      {
        op: log.op,
        layer: 'adapter',
        connectionId: context.connectionId,
        followId: command.followId,
        known,
        ...log.counts(),
      },
      log.message,
    );
  });
}
