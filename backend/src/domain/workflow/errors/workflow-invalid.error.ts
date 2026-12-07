import { DomainError } from '@domain/shared';

/** The version asked for does not pass the validation — it is saved, never activated (D-10). */
export class WorkflowInvalidError extends DomainError {
  readonly code = 'WORKFLOW_INVALID';
  readonly messageKey = 'workflow.error.invalid';

  constructor(
    readonly workflowId: string,
    readonly version: number,
    readonly errorCount: number,
  ) {
    super(`workflow ${workflowId} version ${String(version)} is invalid`, {
      version,
      errors: errorCount,
    });
  }
}
