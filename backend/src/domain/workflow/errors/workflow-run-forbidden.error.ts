import { DomainError } from '@domain/shared';

/** Watching a run of somebody else (plan 32, B-30, S-156) — `FORBIDDEN`. */
export class WorkflowRunForbiddenError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly messageKey = 'workflow.error.runForbidden';

  constructor(readonly runId: string) {
    super(`run ${runId} belongs to somebody else`);
  }
}
