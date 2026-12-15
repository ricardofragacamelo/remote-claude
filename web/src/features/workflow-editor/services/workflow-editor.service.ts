import type {
  WorkflowActionsPayload,
  WorkflowPatternsPayload,
  WorkflowDetailPayload,
  WorkflowDryRun,
  WorkflowDryRunRequest,
  WorkflowValidationPayload,
  WorkflowVersion,
  WorkflowVersionListPayload,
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

/** The ready-made patterns of the palette (plan 40, B-13): steps that already work together. */
export function fetchWorkflowPatterns(): Promise<WorkflowPatternsPayload> {
  return api.get('/workflow-patterns');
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

/**
 * The next version of a workflow (plan 36, B-18): the text, with `If-Match` naming the version it
 * was read at — `412 WORKFLOW_CHANGED` when another one was saved after it (D-11).
 */
export function saveWorkflowText(
  id: string,
  yaml: string,
  version: number,
): Promise<WorkflowDetailPayload> {
  return api.put(
    `/workflows/${enc(id)}`,
    { yaml },
    { headers: { 'if-match': `"${String(version)}"` } },
  );
}

/** A new workflow with [yaml] — "copy mine to a new workflow" (D-11, S-90). */
export function createWorkflowFromText(yaml: string): Promise<WorkflowDetailPayload> {
  return api.post('/workflows', { yaml });
}

/** One version of a workflow, with its text and its graph (plan 36, B-19). */
export function fetchWorkflowVersion(id: string, version: number): Promise<WorkflowVersion> {
  return api.get(`/workflows/${enc(id)}/versions/${String(version)}`);
}

/** The versions of a workflow, the newest first, with how many runs used each (S-91). */
export function fetchWorkflowVersions(id: string): Promise<WorkflowVersionListPayload> {
  return api.get(`/workflows/${enc(id)}/versions`);
}

/** Version [version] again, as the next one (S-93). */
export function restoreWorkflowVersion(
  id: string,
  version: number,
): Promise<WorkflowDetailPayload> {
  return api.post(`/workflows/${enc(id)}/versions/${String(version)}/restore`, {});
}

/** A run of the flow with no effect (plan 36, B-20): the text on the editor, the inputs, the choices. */
export function dryRunWorkflow(id: string, ask: WorkflowDryRunRequest): Promise<WorkflowDryRun> {
  return api.post(`/workflows/${enc(id)}/dry-run`, ask);
}
