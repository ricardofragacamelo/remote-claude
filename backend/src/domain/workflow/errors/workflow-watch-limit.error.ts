import { DomainError } from '@domain/shared';

/** Activating a `files.changed` workflow over the installation's ceiling of watchers — `409` (D-09). */
export class WorkflowWatchLimitError extends DomainError {
  readonly code = 'WORKFLOW_WATCH_LIMIT';
  readonly messageKey = 'workflow.error.watchLimit';

  constructor(readonly max: number) {
    super(`no more than ${String(max)} watched folders`, { max });
  }
}
