import type { WorkflowRunFlowPayload } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';

/**
 * A run drawn on the flow of the version it ran (plan 36, B-23): the state of each node for [item],
 * or for the batch the server picks — the current, or the last that started.
 */
export function fetchRunGraph(
  runId: string,
  item: number | null,
  signal: AbortSignal,
): Promise<WorkflowRunFlowPayload> {
  const query = item === null ? '' : `?item=${String(item)}`;
  return api.get(`/workflow-runs/${encodeURIComponent(runId)}/graph${query}`, { signal });
}
