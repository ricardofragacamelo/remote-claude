import { randomUUID } from 'node:crypto';

import { z } from 'zod';
import { OnEvent } from '@nestjs/event-emitter';
import { Inject, Injectable } from '@nestjs/common';

import { LOGGER, type Logger } from '@shared/logging/logger';
import { RateLimitedError } from '@shared/errors/rate-limited.error';
import { WORKFLOW_BUILDER_CHANGED } from '@adapter/outbound/workflow/workflow-builder.listeners';
import type { WorkflowBuilderChangedEvent } from '@adapter/outbound/workflow/workflow-builder.listeners';
import type { WorkflowBuilder } from '@application/workflow';
import { SessionHub } from '@infra/websocket/session-hub';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import { toConversationPayload } from '../../http/workflow-builder/workflow-builder.payload';
import type { ContractCommandHandler } from '../contract-command.gateway-handler';
import { payloadOf } from '../frame-payload';
import { WatchStreams, unwatchHandler, unwatchSchema } from '../watch-streams';
import type { WsCommandContext, WsCommandHandler, WsCommandOutcome } from '../ws-command';

/** How many conversations of the assistant one connection watches at once. */
export const BUILDER_WATCHES_PER_CONNECTION = 8;

/** The payloads of the `workflowBuilder.*` commands, as the contract declares them. */
export const builderWatchSchemas = {
  watch: z.object({ conversationId: z.string().min(1).max(128) }),
  unwatch: unwatchSchema,
};

/** One watch of a conversation: on which connection, by whom. */
interface BuilderWatch {
  readonly watchId: string;
  readonly connectionId: string;
  readonly conversationId: string;
}

/**
 * The watches of the assistant's conversations (plan 39, B-07; D-10): each move of a conversation —
 * a request taken, a round, a proposal, a failure, the end — to every watch of it, on the
 * connection's own `seq`, with the whole conversation. Nothing is replayed: a client that reconnects
 * watches again, and the answer carries the conversation as it is.
 */
@Injectable()
export class BuilderWatchHub {
  private readonly watches = new Map<string, BuilderWatch>();
  private readonly streams: WatchStreams;

  constructor(
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(ConnectionRegistry) registry: ConnectionRegistry,
    @Inject(FrameBuilder) frames: FrameBuilder,
    @Inject(SessionHub) hub: SessionHub,
  ) {
    this.streams = new WatchStreams({ registry, frames, hub });
  }

  watch(connectionId: string, conversationId: string): string {
    const watchId = randomUUID();
    this.watches.set(watchId, { watchId, connectionId, conversationId });
    this.streams.open(connectionId);
    return watchId;
  }

  /** Whether [watchId] was a watch of [connectionId] — one of another connection is left alone. */
  unwatch(connectionId: string, watchId: string): boolean {
    const watch = this.watches.get(watchId);
    if (watch?.connectionId !== connectionId) {
      return false;
    }
    this.watches.delete(watchId);
    if (this.countOf(connectionId) === 0) {
      this.streams.close(connectionId);
    }
    return true;
  }

  /** The connection went: its watches go with it — how many there were (S-35). */
  release(connectionId: string): number {
    this.streams.close(connectionId);
    let released = 0;
    for (const watch of [...this.watches.values()]) {
      if (watch.connectionId === connectionId) {
        this.watches.delete(watch.watchId);
        released += 1;
      }
    }
    return released;
  }

  countOf(connectionId: string): number {
    return [...this.watches.values()].filter((watch) => watch.connectionId === connectionId).length;
  }

  @OnEvent(WORKFLOW_BUILDER_CHANGED)
  changed(event: WorkflowBuilderChangedEvent): void {
    const { conversation } = event;
    for (const watch of this.watches.values()) {
      if (watch.conversationId !== conversation.id) {
        continue;
      }
      const seq =
        this.streams.of(watch.connectionId)?.send('workflowBuilder.changed', {
          watchId: watch.watchId,
          conversation: toConversationPayload(conversation),
        }) ?? null;
      this.logger.debug(
        {
          op: 'workflowBuilder.watch',
          layer: 'adapter',
          connectionId: watch.connectionId,
          watchId: watch.watchId,
          conversation: conversation.id,
          state: conversation.state,
          round: conversation.round,
          seq,
        },
        'a move of a conversation with the assistant sent to a watch',
      );
    }
  }
}

/**
 * `workflowBuilder.watch { conversationId }` (plan 39, B-07): a conversation of the caller —
 * another's, or one that is gone, is `WORKFLOW_BUILDER_NOT_FOUND`, never said which (S-31). The ack
 * carries the conversation as it is (S-30).
 */
export class WorkflowBuilderWatchHandler implements WsCommandHandler {
  readonly type = 'workflowBuilder.watch';

  /** @param deps the hub of the watches, the conversations and the log */
  constructor(
    private readonly deps: {
      readonly hub: BuilderWatchHub;
      readonly builder: Pick<WorkflowBuilder, 'read'>;
      readonly logger: Logger;
    },
  ) {}

  handle(context: WsCommandContext): Promise<WsCommandOutcome> {
    const { hub, builder, logger } = this.deps;
    if (hub.countOf(context.connectionId) >= BUILDER_WATCHES_PER_CONNECTION) {
      throw new RateLimitedError('workflowBuilderWatch', BUILDER_WATCHES_PER_CONNECTION, 1);
    }
    const command = payloadOf(context.frame, builderWatchSchemas.watch);
    const conversation = builder.read(command.conversationId, context.userId.value);
    const watchId = hub.watch(context.connectionId, conversation.id);
    logger.debug(
      {
        op: 'workflowBuilder.watch',
        layer: 'adapter',
        connectionId: context.connectionId,
        watchId,
        conversation: conversation.id,
        state: conversation.state,
      },
      'a conversation with the assistant watched',
    );
    return Promise.resolve({
      ack: {
        type: 'workflowBuilder.watching',
        payload: { watchId, conversation: toConversationPayload(conversation) },
      },
      then: [],
      publish: () => {},
    });
  }
}

/** `workflowBuilder.unwatch { watchId }`: idempotent — a watch already gone is acknowledged (S-34). */
export function builderUnwatchHandler(
  hub: BuilderWatchHub,
  logger: Logger,
): ContractCommandHandler<z.infer<typeof builderWatchSchemas.unwatch>> {
  return unwatchHandler(
    'workflowBuilder.unwatch',
    (connectionId, watchId) => hub.unwatch(connectionId, watchId),
    {
      logger,
      op: 'workflowBuilder.watch',
      message: 'a conversation with the assistant unwatched',
    },
  );
}
