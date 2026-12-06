import { create } from 'zustand';

import { conversationKey } from '@/shared/lib/conversation';
import type { ConversationRef } from '@/shared/lib/conversation';

/**
 * A tool call somebody asked to see in its conversation — "open in the conversation", from the trail
 * (plan 14, B-27). One at a time: a new ask replaces the one before; the reader of that conversation
 * takes it, reads back until the call is on screen, and lets it go.
 */
interface ToolReveal {
  readonly pending: AskedCall | null;
  /** The last call asked for that its conversation, read to its first message, did not have. */
  readonly missing: AskedCall | null;
  request(conversation: ConversationRef, toolUseId: string): void;
  /** The call is on screen: nothing is asked any more. */
  shown(): void;
  /** The conversation was read to its first message without the call (S-121). */
  missed(): void;
}

/** A tool call of a conversation, by the key of the conversation. */
interface AskedCall {
  readonly conversation: string;
  readonly toolUseId: string;
}

export const useToolRevealStore = create<ToolReveal>()((set) => ({
  pending: null,
  missing: null,
  request: (conversation, toolUseId) => {
    set({ pending: { conversation: conversationKey(conversation), toolUseId }, missing: null });
  },
  shown: () => {
    set({ pending: null });
  },
  missed: () => {
    set((state) => ({ pending: null, missing: state.pending }));
  },
}));

/** Asks the reader of `conversation` to show the tool call `toolUseId`, highlighted. */
export function requestToolReveal(conversation: ConversationRef, toolUseId: string): void {
  useToolRevealStore.getState().request(conversation, toolUseId);
}
