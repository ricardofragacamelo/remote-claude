import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import {
  endBuilderConversation,
  fetchBuilderConversation,
  openBuilderConversation,
  sendBuilderTurn,
  watchBuilderConversation,
} from '../services/workflow-builder.service';

const builderKeys = {
  conversation: (id: string) => ['workflowBuilder', 'conversation', id] as const,
};

/** Whether the agent is still answering (S-62). */
export function isAnswering(conversation: WorkflowBuilderConversation | null): boolean {
  return conversation?.state === 'thinking' || conversation?.state === 'fixing';
}

/** The conversation with the assistant of one editor, and what the panel does to it. */
export interface BuilderControl {
  readonly conversation: WorkflowBuilderConversation | null;
  /** Why opening or sending failed, or the conversation was lost (S-70). */
  readonly error: AppError | null;
  readonly opening: boolean;
  readonly sending: boolean;
  start(workspace: string, model: string | null): void;
  send(prompt: string, yaml: string): void;
  /** Ends the conversation — the panel offers to start another (S-77). */
  end(): void;
  /** The conversation was lost — the backend restarted (plan 39, S-87). */
  readonly gone: boolean;
}

/**
 * One conversation with the workflow assistant per editor (plan 38, B-12; D-12; plan 39, B-17; D-10):
 * opens it, sends the requests with the text of the editor, follows it by a watch on the socket — no
 * polling —, reads it again when the watch says it is stale, and ends it when the editor goes away —
 * once (S-63, S-88).
 */
export function useBuilderConversation(workflowId: string): BuilderControl {
  const { i18n } = useTranslation();
  const client = useQueryClient();
  const [id, setId] = useState<string | null>(null);
  const live = useRef<string | null>(null);

  const [gone, setGone] = useState(false);
  // How many moves the watch brought — a request's own answer is older than any that came after it.
  const moves = useRef(0);

  const query = useQuery<WorkflowBuilderConversation, AppError>({
    queryKey: builderKeys.conversation(id ?? ''),
    queryFn: () => fetchBuilderConversation(String(id)),
    enabled: id !== null,
    refetchOnWindowFocus: false,
  });

  const adopt = useCallback(
    (conversation: WorkflowBuilderConversation) => {
      client.setQueryData(builderKeys.conversation(conversation.id), conversation);
    },
    [client],
  );

  // The watch of the conversation: each move into the cache, stale read again, gone said (S-83…S-87).
  useEffect(() => {
    if (id === null) {
      return undefined;
    }
    return watchBuilderConversation(id, {
      onConversation: (conversation) => {
        moves.current += 1;
        adopt(conversation);
      },
      onStale: () => {
        void client.invalidateQueries({ queryKey: builderKeys.conversation(id) });
      },
      onGone: () => {
        logger.info({ op: 'workflowBuilder.watch', conversation: id }, 'conversation gone');
        setGone(true);
      },
    });
  }, [id, adopt, client]);

  const opening = useMutation<
    WorkflowBuilderConversation,
    AppError,
    { workspace: string; model: string | null }
  >({
    mutationFn: ({ workspace, model }) =>
      openBuilderConversation({
        workflowId,
        workspace,
        model,
        locale: i18n.language === 'pt-BR' ? 'pt-BR' : 'en',
      }),
    onSuccess: (conversation) => {
      logger.debug(
        { op: 'workflowBuilder.open', conversation: conversation.id },
        'assistant opened',
      );
      adopt(conversation);
      live.current = conversation.id;
      setGone(false);
      setId(conversation.id);
    },
  });

  const sending = useMutation<
    WorkflowBuilderConversation,
    AppError,
    { prompt: string; yaml: string; moves: number }
  >({
    mutationFn: ({ prompt, yaml }) => sendBuilderTurn(String(id), { prompt, yaml }),
    // A quick turn reaches the watch before its request is answered: the newer state stays (S-83).
    onSuccess: (conversation, asked) => {
      if (moves.current === asked.moves) {
        adopt(conversation);
      }
    },
  });

  const close = useCallback((which: string | null) => {
    if (which === null) {
      return;
    }
    live.current = null;
    endBuilderConversation(which).catch((error: unknown) => {
      logger.debug(
        { op: 'workflowBuilder.end', conversation: which, err: String(error) },
        'ending the assistant failed — its session ends idle',
      );
    });
  }, []);

  useEffect(
    () => () => {
      close(live.current);
    },
    [close],
  );

  return {
    conversation: id === null ? null : (query.data ?? null),
    error: opening.error ?? sending.error ?? query.error ?? null,
    opening: opening.isPending,
    sending: sending.isPending,
    start: (workspace, model) => {
      opening.mutate({ workspace, model });
    },
    send: (prompt, yaml) => {
      if (id !== null) {
        sending.mutate({ prompt, yaml, moves: moves.current });
      }
    },
    end: () => {
      close(id);
      opening.reset();
      sending.reset();
      setGone(false);
      setId(null);
    },
    gone,
  };
}
