import type {
  EngineModelsPayload,
  WorkflowBuilderBind,
  WorkflowBuilderChangedPayload,
  WorkflowBuilderConversation,
  WorkflowBuilderOpen,
  WorkflowBuilderTurnRequest,
} from '@remote-claude/contracts';
import {
  isWorkflowBuilderChangedPayload,
  isWorkflowBuilderWatchingPayload,
} from '@remote-claude/contracts';

import { api, withFolder } from '@/shared/api';
import { openNumberedStream } from '@/shared/api/numbered-stream';
import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
import { wsClient } from '@/shared/api/ws';

const enc = encodeURIComponent;
const BASE = '/workflow-builder/conversations';

/** Opens a conversation with the workflow assistant, and its session (plan 38, B-12). */
export function openBuilderConversation(
  body: WorkflowBuilderOpen,
): Promise<WorkflowBuilderConversation> {
  return api.post(BASE, body);
}

/** A request and the text in the editor now — the body never reaches a log. */
export function sendBuilderTurn(
  id: string,
  body: WorkflowBuilderTurnRequest,
): Promise<WorkflowBuilderConversation> {
  return api.post(`${BASE}/${enc(id)}/turns`, body);
}

/** Where the conversation is — read once, and again when its watch says so (plan 39, D-10). */
export function fetchBuilderConversation(id: string): Promise<WorkflowBuilderConversation> {
  return api.get(`${BASE}/${enc(id)}`);
}

/** Hands a conversation that wrote a workflow to the workflow made of it (plan 41, D-06). */
export function bindBuilderConversation(
  id: string,
  workflowId: string,
): Promise<WorkflowBuilderConversation> {
  return api.patch(`${BASE}/${enc(id)}`, { workflowId } satisfies WorkflowBuilderBind);
}

/** Ends the conversation and its session; twice is done. */
export function endBuilderConversation(id: string): Promise<void> {
  return api.delete(`${BASE}/${enc(id)}`);
}

/** The models of [engine] for [folder] — what the panel offers to choose from (D-13). */
export async function fetchBuilderModels(
  engine: string,
  folder: string,
): Promise<EngineModelsPayload['models']> {
  return (
    await api.get<Pick<EngineModelsPayload, 'models'>>(
      withFolder(`/engines/${enc(engine)}/models`, folder),
    )
  ).models;
}

/** What a watch of a conversation hears (plan 39, B-17; D-10). */
export interface BuilderWatchListener {
  /** The conversation as it is now — the answer of the watch, and each move after it. */
  onConversation(conversation: WorkflowBuilderConversation): void;
  /** A frame was lost, or the socket came back: read the conversation again. */
  onStale(): void;
  /** The conversation is gone — the backend restarted — or is not the person's (S-87). */
  onGone(): void;
}

/**
 * Watches one conversation with the assistant on the socket (plan 39, B-17): its state from now on,
 * the conversation whole in each frame. What the agent does comes from its session's own attach.
 *
 * @returns what stops watching
 */
export function watchBuilderConversation(
  conversationId: string,
  listener: BuilderWatchListener,
  transport: SubscriptionTransport = wsClient,
): () => void {
  return openNumberedStream(
    {
      open: 'workflowBuilder.watch',
      close: 'workflowBuilder.unwatch',
      idField: 'watchId',
      payload: { conversationId },
      acknowledgement: (frame) => {
        if (!isWorkflowBuilderWatchingPayload(frame.payload)) {
          return null;
        }
        listener.onConversation(frame.payload.conversation);
        return frame.payload.watchId;
      },
      eventOf: (frame) =>
        frame.type === 'workflowBuilder.changed' && isWorkflowBuilderChangedPayload(frame.payload)
          ? frame.payload.watchId
          : null,
      // Only a frame `eventOf` took reaches here: its payload is a change already.
      onEvent: (frame) => {
        listener.onConversation(
          (frame.payload as unknown as WorkflowBuilderChangedPayload).conversation,
        );
      },
      onStale: () => {
        listener.onStale();
      },
      onRefused: () => {
        listener.onGone();
      },
    },
    transport,
  );
}
