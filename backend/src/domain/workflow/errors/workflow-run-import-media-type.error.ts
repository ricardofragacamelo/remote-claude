import { DomainError } from '@domain/shared';

/**
 * A file that is neither a package (a `.zip`) nor the text of a run — by its content, never its
 * extension (plan 33, B-12): `415`.
 */
export class WorkflowRunImportMediaTypeError extends DomainError {
  readonly code = 'UNSUPPORTED_MEDIA_TYPE';
  readonly messageKey = 'workflow.error.runImportMediaType';

  constructor(readonly fileName: string) {
    super(`${fileName} is neither a package of a run nor its text`, { fileName });
  }
}
