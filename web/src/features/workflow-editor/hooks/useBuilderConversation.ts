import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation, WorkflowBuilderOpen } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { turnOf } from '../lib/quick-asks';
import type { Ask } from '../lib/quick-asks';
import type { WorkflowAgent } from '../lib/workflow-agent';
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

/** How a conversation starts besides its folder and its model (plan 41, D-01). */
export interface StartOptions {
  /** Absent, `build`. */
  readonly purpose?: WorkflowBuilderOpen['purpose'];
  /** The run a `diagnose` explains. */
  readonly runId?: string;
  /** The request that goes as soon as it opens, with the text then (S-55). */
  readonly first?: { readonly ask: Ask; readonly yaml: string };
}

/** A request that did not go: it comes back to the box — `nonce` tells one refused twice apart. */
export interface RefusedAsk {
  readonly ask: Ask;
  readonly nonce: number;
}

/** The conversation with the assistant of one editor, and what the panel does to it. */
export interface BuilderControl {
  readonly conversation: WorkflowBuilderConversation | null;
  /** Why opening or sending failed, or the conversation was lost (S-70). */
  readonly error: AppError | null;
  readonly opening: boolean;
  readonly sending: boolean;
  /** A conversation another screen opened is being read. */
  readonly loading?: boolean;
  /** [workspace] is `null` only for a `diagnose`, which reads the folder of the failure (D-18). */
  /** [agent] — its engine, model and effort, each `null` for that agent's configured default. */
  start(workspace: string | null, agent: WorkflowAgent, options?: StartOptions): void;
  send(ask: Ask, yaml: string): void;
  /** The text the last request carried — what "the text changed since" is measured against; `null` unknown. */
  readonly sentText: string | null;
  /** The last request the backend refused, for the box to give it back (plan 41, S-63). */
  readonly refused: RefusedAsk | null;
  /** Ends the conversation — the panel offers to start another (S-77). */
  end(): void;
  /** Lets the conversation go without ending it — another screen takes it (plan 41, D-06). */
  release(): void;
  /** The conversation was lost — the backend restarted (plan 39, S-87). */
  readonly gone: boolean;
}

/** A request on its way: to which conversation, with which text, and how many moves came before it. */
interface Sending {
  readonly id: string;
  readonly ask: Ask;
  readonly yaml: string;
  readonly moves: number;
}

/**
 * One conversation with the workflow assistant per editor (plan 38, B-12; D-12; plan 39, B-17; D-10):
 * opens it, sends the requests with the text of the editor, follows it by a watch on the socket — no
 * polling —, reads it again when the watch says it is stale, and ends it when the editor goes away —
 * once (S-63, S-88).
 *
 * @param workflowId `null` where a new one is being described (plan 41, D-06)
 * @param adopted a conversation another screen opened, to go on with
 */
export function useBuilderConversation(
  workflowId: string | null,
  adopted: string | null = null,
): BuilderControl {
  const { i18n } = useTranslation();
  const client = useQueryClient();
  const [id, setId] = useState<string | null>(adopted);
  // What ending this screen ends: the conversation, once it was heard of.
  const live = useRef<string | null>(null);
  // Another screen has it now: what is still heard of it here does not make it this one's again.
  const released = useRef(false);
  const [gone, setGone] = useState(false);
  const [sentText, setSentText] = useState<string | null>(null);
  const [refused, setRefused] = useState<RefusedAsk | null>(null);
  // How many moves the watch brought — a request's own answer is older than any that came after it.
  const moves = useRef(0);
  // A request is on its way: a second press in the same instant sends nothing (plan 41, S-56).
  const busy = useRef(false);

  const query = useQuery<WorkflowBuilderConversation, AppError>({
    queryKey: builderKeys.conversation(id ?? ''),
    queryFn: () => fetchBuilderConversation(String(id)),
    enabled: id !== null,
    // Read only when there is nothing yet, or when the watch says it is stale: a read that crosses the
    // first request on its way would put the state before it back (plan 41, S-55).
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  const adopt = useCallback(
    (conversation: WorkflowBuilderConversation) => {
      live.current = released.current ? null : conversation.id;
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

  const sending = useMutation<WorkflowBuilderConversation, AppError, Sending>({
    mutationFn: (asked) => sendBuilderTurn(asked.id, turnOf(asked.ask, asked.yaml)),
    // A quick turn reaches the watch before its request is answered: the newer state stays (S-83).
    onSuccess: (conversation, asked) => {
      if (moves.current === asked.moves) {
        adopt(conversation);
      }
    },
    onError: (_error, asked) => {
      setRefused({ ask: asked.ask, nonce: Date.now() });
    },
    onSettled: () => {
      busy.current = false;
    },
  });

  const opening = useMutation<
    WorkflowBuilderConversation,
    AppError,
    { workspace: string | null; agent: WorkflowAgent; options: StartOptions }
  >({
    mutationFn: ({ workspace, agent, options }) =>
      openBuilderConversation({
        workflowId,
        workspace,
        engine: agent.engine,
        model: agent.model,
        effort: agent.effort,
        locale: i18n.language === 'pt-BR' ? 'pt-BR' : 'en',
        ...(options.purpose === undefined ? {} : { purpose: options.purpose }),
        ...(options.runId === undefined ? {} : { runId: options.runId }),
      }),
    onSuccess: (conversation, { options }) => {
      released.current = false;
      logger.debug(
        { op: 'workflowBuilder.open', conversation: conversation.id, purpose: options.purpose },
        'assistant opened',
      );
      adopt(conversation);
      setGone(false);
      setId(conversation.id);
      if (options.first === undefined) {
        busy.current = false;
        return;
      }
      setSentText(options.first.yaml);
      sending.mutate({ id: conversation.id, ...options.first, moves: moves.current });
    },
    onError: (_error, { options }) => {
      busy.current = false;
      if (options.first !== undefined) {
        setRefused({ ask: options.first.ask, nonce: Date.now() });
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
    loading: id !== null && query.isLoading,
    sentText,
    refused,
    start: (workspace, agent, options = {}) => {
      if (!busy.current) {
        busy.current = true;
        opening.mutate({ workspace, agent, options });
      }
    },
    send: (ask, yaml) => {
      if (id !== null && !busy.current) {
        busy.current = true;
        setSentText(yaml);
        sending.mutate({ id, ask, yaml, moves: moves.current });
      }
    },
    end: () => {
      close(id);
      opening.reset();
      sending.reset();
      setGone(false);
      setId(null);
      setSentText(null);
      setRefused(null);
    },
    release: () => {
      released.current = true;
      live.current = null;
    },
    gone,
  };
}
