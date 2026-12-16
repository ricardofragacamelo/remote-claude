import type { WorkflowSummary } from '@remote-claude/contracts';

/** What a workflow is now — the chip of its row (S-188). */
export type WorkflowState = 'active' | 'pending' | 'inactive' | 'invalid';

export function stateOf(workflow: WorkflowSummary): WorkflowState {
  if (!workflow.valid && workflow.activeVersion === null) {
    return 'invalid';
  }
  if (workflow.activeVersion === null) {
    return 'inactive';
  }
  return workflow.latestVersion > workflow.activeVersion && workflow.valid ? 'pending' : 'active';
}
