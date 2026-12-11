import { DomainError } from '@domain/shared';

/**
 * A folder a run of a model was asked in that no root of the allowlist lets the user use (plan 34,
 * S-172): the same answer, and the same `403`, as the workspace module gives — said by the workflow,
 * which reaches the allowlist only by its port.
 */
export class WorkflowFolderNotAllowedError extends DomainError {
  readonly code = 'WORKSPACE_NOT_ALLOWED';
  readonly messageKey = 'workspace.error.notAllowed';

  constructor(readonly folder: string) {
    super(`${folder} is not under a root the user may use`, { path: folder });
  }
}
