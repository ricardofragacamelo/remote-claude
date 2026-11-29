import type { TranscriptStore } from '@application/transcript';
import type { ConversationTitles, ConversationToName } from '@application/usage';
import type { Clock } from '@domain/shared';
import { ConversationRef } from '@domain/engine';
import type { Logger } from '@shared/logging/logger';

/** How long a title is trusted before the history is asked again. */
export const TITLE_TTL_MS = 5 * 60_000;

/** How many titles are kept at most — the oldest goes first. */
export const TITLE_CACHE_SIZE = 500;

interface Cached {
  readonly title: string | null;
  readonly at: number;
}

/**
 * The title of a conversation from the history (plan 16, B-09, S-43), read only and cached: the
 * breakdown names a page of conversations at once, and the history reads a file per question.
 *
 * Never throws: a history that cannot answer is logged at `warn` and answered `null`, and the
 * screen shows a short id — the row still goes out. A conversation that is gone is `null` too.
 */
export class ConversationTitlesAdapter implements ConversationTitles {
  private readonly cache = new Map<string, Cached>();

  constructor(
    private readonly store: TranscriptStore,
    private readonly clock: Clock,
    private readonly logger: Logger,
  ) {}

  async titleOf(conversation: ConversationToName): Promise<string | null> {
    const ref = ConversationRef.parse(conversation.engine, conversation.conversationId);
    if (ref === null) {
      return null;
    }

    const now = this.clock.now().getTime();
    const cached = this.cache.get(ref.key);
    if (cached !== undefined && now - cached.at < TITLE_TTL_MS) {
      return cached.title;
    }

    try {
      const session = await this.store.find(ref);
      const title = session === null || session.summary.trim() === '' ? null : session.summary;
      this.remember(ref.key, { title, at: now });
      return title;
    } catch (error) {
      this.logger.warn(
        { op: 'usage.conversationTitle', layer: 'adapter', engine: ref.engine.value, err: error },
        'the history could not name a conversation; the usage row shows its id',
      );
      return null;
    }
  }

  private remember(key: string, value: Cached): void {
    this.cache.delete(key);
    this.cache.set(key, value);
    if (this.cache.size > TITLE_CACHE_SIZE) {
      const oldest = this.cache.keys().next();
      if (oldest.done !== true) {
        this.cache.delete(oldest.value);
      }
    }
  }
}
