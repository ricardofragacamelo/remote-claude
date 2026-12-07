import { DomainError } from '@domain/shared';

/** Why a file cannot be read as a workflow at all (plan 32, D-04). */
export const WORKFLOW_IMPORT_REFUSALS = [
  'notYaml',
  'unknownFormat',
  'futureFormat',
  'notWorkflow',
  // An entry of a `.zip` with an absolute path or `..` (S-177): the whole file is refused.
  'unsafeEntry',
] as const;

export type WorkflowImportRefusal = (typeof WORKFLOW_IMPORT_REFUSALS)[number];

/**
 * The file is not the format — `422` (D-04): the request is right, the file is what does not
 * serve. Nothing is read "as it happens to parse".
 */
export class WorkflowImportUnsupportedError extends DomainError {
  readonly code = 'WORKFLOW_IMPORT_UNSUPPORTED';
  readonly messageKey = 'workflow.error.importUnsupported';

  constructor(
    readonly reason: WorkflowImportRefusal,
    readonly fileName: string | null,
  ) {
    super(`workflow import refused: ${reason}`, { reason, fileName });
  }
}
