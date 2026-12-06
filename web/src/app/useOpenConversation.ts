import { useCallback } from 'react';
import { useNavigate } from '@tanstack/react-router';

import type { ConversationTarget, SessionTarget } from '@/features/audit';
import { conversationKey } from '@/shared/lib/conversation';

/**
 * Opens the conversation an invocation ran in, in the panel of its folder, at the call — "open in
 * the conversation", from the trail (plan 14, B-27, D-13).
 */
export function useOpenConversation(): (target: ConversationTarget) => void {
  const navigate = useNavigate();

  return useCallback(
    ({ folder, conversation, toolUseId }: ConversationTarget) => {
      void navigate({
        to: '/workbench',
        search: {
          folder,
          conversation: conversationKey(conversation),
          around: toolUseId ?? undefined,
        },
      });
    },
    [navigate],
  );
}

/** Opens a live session in the panel of its folder — where the whole diff of a call is (plan 14, B-28). */
export function useOpenSession(): (target: SessionTarget) => void {
  const navigate = useNavigate();

  return useCallback(
    ({ folder, sessionId }: SessionTarget) => {
      void navigate({ to: '/workbench', search: { folder, session: sessionId } });
    },
    [navigate],
  );
}
