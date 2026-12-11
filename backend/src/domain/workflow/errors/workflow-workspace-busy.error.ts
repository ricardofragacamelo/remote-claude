import { DomainError } from '@domain/shared';

/**
 * Another run of work holds the folder (plan 34, D-19, S-117): `409`, with the run that holds it —
 * a second one gets a worktree of its own, or waits for the first to finish.
 */
export class WorkflowWorkspaceBusyError extends DomainError {
  readonly code = 'WORKFLOW_WORKSPACE_BUSY';
  readonly messageKey = 'workflow.error.workspaceBusy';

  constructor(
    readonly folder: string,
    readonly holder: string | null,
  ) {
    super(`run ${String(holder)} holds ${folder}`, { folder, runId: holder });
  }
}
