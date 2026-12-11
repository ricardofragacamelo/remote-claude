import { DomainError } from '@domain/shared';

/**
 * What a run does not have to show (plan 34, B-31, B-32): a log it never kept, or a diff — the run
 * works outside git (`noGit`), or the batch, or the run, left no commit (`noCommit`). `404`.
 */
export class WorkflowEvidenceNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_EVIDENCE_NOT_FOUND';
  readonly messageKey = 'workflow.error.evidenceNotFound';

  constructor(
    readonly runId: string,
    readonly reason: 'noLog' | 'noGit' | 'noCommit',
  ) {
    super(`run ${runId} has no such evidence: ${reason}`, { reason });
  }
}
