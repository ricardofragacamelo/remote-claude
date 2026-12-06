import { useEffect } from 'react';

import { conversationKey } from '@/shared/lib/conversation';
import type { ConversationRef } from '@/shared/lib/conversation';
import { useToolRevealStore } from '../store/tool-reveal.store';
import type { ConversationHistory } from './useConversationHistory';

/** The row of a tool call on screen, by its id — the one `ToolRow` marks. */
function rowOf(toolUseId: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('[data-tool-use-id]')].find(
    (row) => row.dataset['toolUseId'] === toolUseId,
  );
}

/**
 * Shows the tool call somebody asked for in this conversation (plan 14, B-27, S-119): reads back a
 * page at a time until its row is on screen, then scrolls to it and marks it. A conversation read to
 * its first message without it says so (S-121) — the call is no longer in the transcript.
 *
 * @returns whether the call asked for in this conversation is not in it
 */
export function useToolReveal(
  conversation: ConversationRef,
  history: ConversationHistory,
): boolean {
  const key = conversationKey(conversation);
  const asked = useToolRevealStore((state) =>
    state.pending?.conversation === key ? state.pending.toolUseId : null,
  );
  const missing = useToolRevealStore((state) => state.missing?.conversation === key);
  const shown = useToolRevealStore((state) => state.shown);
  const missed = useToolRevealStore((state) => state.missed);
  const { isLoading, hasEarlier, isLoadingEarlier, earlierError, loadEarlier } = history;
  const messages = history.conversation.messages;

  useEffect(() => {
    if (asked === null || isLoading || isLoadingEarlier) {
      return;
    }
    const row = rowOf(asked);
    if (row !== undefined) {
      row.dataset['revealed'] = 'true';
      row.scrollIntoView({ block: 'center' });
      shown();
    } else if (hasEarlier && earlierError === null) {
      loadEarlier();
    } else {
      missed();
    }
  }, [
    asked,
    earlierError,
    hasEarlier,
    isLoading,
    isLoadingEarlier,
    loadEarlier,
    messages,
    missed,
    shown,
  ]);

  return missing;
}
