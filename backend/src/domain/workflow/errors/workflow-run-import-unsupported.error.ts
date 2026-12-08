import { DomainError } from '@domain/shared';

/**
 * A record of a format this installation does not read — unknown, or a future version (plan 33,
 * B-13): `422`, and never read "as it happens to parse".
 */
export class WorkflowRunImportUnsupportedError extends DomainError {
  readonly code = 'WORKFLOW_RUN_IMPORT_UNSUPPORTED';
  readonly messageKey = 'workflow.error.runImportUnsupported';

  constructor(readonly format: string | null) {
    super(`run import of an unsupported format: ${format ?? '(none)'}`, { format });
  }
}
