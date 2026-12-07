import { DomainError } from '@domain/shared';

/** A file that is neither a `.yaml` nor a `.zip` of them, sent as workflows (S-180) — `415`. */
export class WorkflowImportMediaTypeError extends DomainError {
  readonly code = 'UNSUPPORTED_MEDIA_TYPE';
  readonly messageKey = 'workflow.error.importMediaType';

  constructor(readonly fileName: string) {
    super(`${fileName} is not a workflow file`, { fileName });
  }
}
