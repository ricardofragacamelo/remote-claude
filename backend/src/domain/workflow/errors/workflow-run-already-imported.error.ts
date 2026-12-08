import { DomainError } from '@domain/shared';

/**
 * The same package — the same origin and the same content — was already imported by this user
 * (plan 33, D-12, D-13): nothing is written, and the run that exists is named.
 */
export class WorkflowRunAlreadyImportedError extends DomainError {
  readonly code = 'WORKFLOW_RUN_ALREADY_IMPORTED';
  readonly messageKey = 'workflow.error.runAlreadyImported';

  constructor(readonly runId: string) {
    super(`package already imported as run ${runId}`, { runId });
  }
}
