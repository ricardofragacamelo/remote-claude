import { z } from 'zod';

import { decodeHead } from '@application/audit';
import type { AuditFollowSink, AuditNotice, FollowAuditUseCase } from '@application/audit';
import type { Logger } from '@shared/logging/logger';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { RateLimitedError } from '@shared/errors/rate-limited.error';
import type { ContractCommandHandler } from '../contract-command.gateway-handler';
import { payloadOf } from '../frame-payload';
import { EndableStream } from '../numbered-stream';
import type { StreamTransport } from '../numbered-stream';
import { unfollowHandler, unfollowPayload } from '../unfollow.gateway-handler';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';

/** How many follows of the trail one connection holds at once (plan 14, D-12). */
export const AUDIT_FOLLOWS_PER_CONNECTION = 4;

/** The payloads of the `audit.*` commands, as the contract declares them. */
export const auditFollowSchemas = {
  follow: z.object({ after: z.string().min(1).max(64).optional() }),
  unfollow: unfollowPayload,
};

/** The transport every follow of the trail shares — and the log it writes to. */
export interface AuditFollowTransport extends StreamTransport {
  readonly logger: Logger;
}

/**
 * One follow of the trail on one socket: its own `seq`, and only the notices — never a line of the
 * trail. The outbound log line says the follow and the count, nothing of what was written.
 */
export class SocketAuditFollowSink extends EndableStream implements AuditFollowSink {
  constructor(
    connectionId: string,
    private readonly auditTransport: AuditFollowTransport,
  ) {
    super(connectionId, auditTransport);
  }

  appended(followId: string, notices: readonly AuditNotice[], head: string): void {
    const seq = this.send('audit.appended', { followId, notices: [...notices], head });
    this.auditTransport.logger.debug(
      {
        op: 'audit.follow',
        layer: 'adapter',
        connectionId: this.connectionId,
        followId,
        seq,
        notices: notices.length,
      },
      'trail notices sent',
    );
  }

  reset(followId: string, reason: 'gap'): void {
    const seq = this.send('audit.reset', { followId, reason });
    this.end();
    this.auditTransport.logger.info(
      {
        op: 'audit.follow',
        layer: 'adapter',
        connectionId: this.connectionId,
        followId,
        seq,
        reason,
      },
      'trail follow reset',
    );
  }
}

/**
 * `audit.follow` (plan 14, B-24): follows the caller's own trail. The subscription is the caller's by
 * the token of the socket — no frame names another person's trail (S-160). The ack goes before any
 * notice; a head the client sends is sent again from the database before the follow goes live.
 */
export class AuditFollowHandler implements WsCommandHandler {
  readonly type = 'audit.follow';

  constructor(
    private readonly follower: FollowAuditUseCase,
    private readonly transport: AuditFollowTransport,
  ) {}

  async handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    const command = payloadOf(context.frame, auditFollowSchemas.follow);
    const after = command.after === undefined ? null : decodeHead(command.after);

    if (command.after !== undefined && after === null) {
      throw new InputValidationError([{ field: 'after', rule: 'invalidHead' }]);
    }
    if (this.follower.followedBy(context.connectionId) >= AUDIT_FOLLOWS_PER_CONNECTION) {
      throw new RateLimitedError('auditFollow', AUDIT_FOLLOWS_PER_CONNECTION, 1);
    }

    const following = await this.follower.follow({
      connectionId: context.connectionId,
      userId: context.userId,
      after,
      sink: new SocketAuditFollowSink(context.connectionId, this.transport),
    });

    this.transport.logger.debug(
      {
        op: 'audit.follow',
        layer: 'adapter',
        connectionId: context.connectionId,
        followId: following.followId,
        after: command.after ?? null,
        subscriptions: this.follower.count,
      },
      'trail followed',
    );

    return {
      ack: {
        type: 'audit.following',
        payload: { followId: following.followId, head: following.head },
      },
      then: [],
      publish: () => {
        void following.start().catch((error: unknown) => {
          this.transport.logger.error(
            { op: 'audit.follow', layer: 'adapter', followId: following.followId, err: error },
            'the trail could not be read again for a follow',
          );
        });
      },
    };
  }
}

/** `audit.unfollow`: idempotent, as every unfollow of the protocol. */
export function auditUnfollowHandler(
  follower: FollowAuditUseCase,
  logger: Logger,
): ContractCommandHandler<z.infer<typeof auditFollowSchemas.unfollow>> {
  return unfollowHandler('audit.unfollow', follower, {
    logger,
    op: 'audit.follow',
    message: 'trail unfollowed',
    counts: () => ({ subscriptions: follower.count }),
  });
}
