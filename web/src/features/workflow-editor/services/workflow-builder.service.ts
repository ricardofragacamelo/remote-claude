import type {
  EngineModelsPayload,
  WorkflowBuilderConversation,
  WorkflowBuilderOpen,
  WorkflowBuilderTurnRequest,
} from '@remote-claude/contracts';

import { api, withFolder } from '@/shared/api';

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

/** Where the conversation is — what the panel polls while it thinks (D-08). */
export function fetchBuilderConversation(id: string): Promise<WorkflowBuilderConversation> {
  return api.get(`${BASE}/${enc(id)}`);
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
