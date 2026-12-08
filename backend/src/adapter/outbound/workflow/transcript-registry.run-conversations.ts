import { Inject, Injectable } from '@nestjs/common';

import type { RunConversations } from '@application/workflow';
import { TranscriptStoreRegistry } from '@application/transcript';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * Whether a conversation an imported run names can be read here (plan 33, B-17): its agent is
 * enabled in this installation — the registry has its history store —, the id is one that agent hands
 * out, and its store has the conversation. Decided by what the installation has, never by the name of
 * an agent; anything else is `false`, never an error (S-107).
 */
@Injectable()
export class TranscriptRegistryRunConversations implements RunConversations {
  constructor(
    @Inject(TranscriptStoreRegistry) private readonly stores: TranscriptStoreRegistry,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async available(conversation: {
    readonly engine: string;
    readonly id: string;
  }): Promise<boolean> {
    if (!this.stores.has(conversation.engine)) {
      return false;
    }
    try {
      const ref = this.stores.conversation(conversation.engine, conversation.id);
      return (await this.stores.find(ref)) !== null;
    } catch (error) {
      this.logger.debug(
        { op: 'workflow.conversation', layer: 'adapter', engine: conversation.engine, err: error },
        'a conversation of an imported run cannot be read here',
      );
      return false;
    }
  }
}
