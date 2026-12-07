import { DomainError } from '@domain/shared';

/**
 * The version named in `If-Match` is not the latest one — `412` (plan 32, D-03): another version
 * was saved after it was read. Carries the latest number, and the diff from the text sent to it.
 */
export class WorkflowChangedError extends DomainError {
  readonly code = 'WORKFLOW_CHANGED';
  readonly messageKey = 'workflow.error.changed';

  constructor(
    readonly workflowId: string,
    readonly currentVersion: number,
    readonly diff: string,
  ) {
    super(`workflow ${workflowId} changed: the latest version is ${String(currentVersion)}`, {
      currentVersion,
      diff,
    });
  }
}
