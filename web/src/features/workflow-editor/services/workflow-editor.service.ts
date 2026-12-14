import type {
  WorkflowActionsPayload,
  WorkflowDetailPayload,
  WorkflowValidationPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';

const enc = encodeURIComponent;

/** The workflow the editor opens: its latest version, with the graph of it (plan 36, B-08). */
export function fetchEditedWorkflow(id: string): Promise<WorkflowDetailPayload> {
  return api.get(`/workflows/${enc(id)}`);
}

/** The catalogue of actions: what the palette, the form and the help are drawn from (plan 36, B-07). */
export function fetchWorkflowActions(): Promise<WorkflowActionsPayload> {
  return api.get('/workflow-actions');
}

/**
 * What the validation finds in a text, and its graph — nothing saved (plan 36, B-13). The text never
 * reaches a log: the client logs the call, never its body.
 */
export function validateWorkflowText(
  yaml: string,
  signal: AbortSignal,
): Promise<WorkflowValidationPayload> {
  return api.post('/workflows/validate', { yaml }, { signal });
}
