import type { WorkflowActionsPayload, WorkflowDetailPayload } from '@remote-claude/contracts';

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
