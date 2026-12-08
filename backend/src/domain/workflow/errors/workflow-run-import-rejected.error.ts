import { DomainError } from '@domain/shared';

/** Why a package is refused (plan 33, B-12, B-13): the rule it broke. */
export const RUN_IMPORT_RULES = [
  'notZip',
  'corrupt',
  'absolutePath',
  'parentPath',
  'backslash',
  'symlink',
  'duplicateEntry',
  'outsideLayout',
  'missingRun',
  'entryTooLarge',
  'totalTooLarge',
  'tooManyEntries',
  'compressionRatio',
  'notText',
  'notYaml',
  'schema',
] as const;

export type RunImportRule = (typeof RUN_IMPORT_RULES)[number];

/** One rule a package broke, and where: the entry, or the path of the field — never its content. */
export interface RunImportRejection {
  readonly rule: RunImportRule;
  readonly field: string;
}

/**
 * A package that is not accepted — `422`, with each rule it broke and the entry or the field it
 * broke it in (`details[]`). The content is never echoed: it came from another machine.
 */
export class WorkflowRunImportRejectedError extends DomainError {
  readonly code = 'WORKFLOW_RUN_IMPORT_REJECTED';
  readonly messageKey = 'workflow.error.runImportRejected';
  readonly details: readonly { readonly field: string; readonly rule: string }[];

  constructor(readonly rejections: readonly RunImportRejection[]) {
    super(
      `run import rejected: ${rejections.map((rejection) => `${rejection.rule}@${rejection.field}`).join(', ')}`,
    );
    this.details = rejections.map((rejection) => ({
      field: rejection.field,
      rule: rejection.rule,
    }));
  }
}
