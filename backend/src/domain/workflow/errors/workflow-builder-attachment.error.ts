import { DomainError } from '@domain/shared';

/** Why a file mentioned to the assistant does not go with the request (plan 41, D-03). */
export type BuilderAttachmentRefusal =
  'tooLarge' | 'totalTooLarge' | 'outside' | 'notText' | 'missing';

/** The code and the sentence of each refusal — written out, so the catalogues prove every one. */
const REFUSALS: Readonly<
  Record<BuilderAttachmentRefusal, { readonly code: string; readonly messageKey: string }>
> = {
  tooLarge: {
    code: 'WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE',
    messageKey: 'workflow.error.attachmentTooLarge',
  },
  totalTooLarge: {
    code: 'WORKFLOW_BUILDER_ATTACHMENTS_TOO_LARGE',
    messageKey: 'workflow.error.attachmentsTooLarge',
  },
  outside: {
    code: 'WORKFLOW_BUILDER_ATTACHMENT_OUTSIDE',
    messageKey: 'workflow.error.attachmentOutside',
  },
  notText: {
    code: 'WORKFLOW_BUILDER_ATTACHMENT_REFUSED',
    messageKey: 'workflow.error.attachmentRefused',
  },
  missing: {
    code: 'WORKFLOW_BUILDER_ATTACHMENT_MISSING',
    messageKey: 'workflow.error.attachmentMissing',
  },
};

/**
 * A file mentioned to the workflow assistant that does not go with the request (plan 41, B-04):
 * `422`, naming the file and never what is in it. A secret is not refused by its name (D-14).
 */
export class WorkflowBuilderAttachmentError extends DomainError {
  readonly code: string;
  readonly messageKey: string;

  /** @param limitKib the ceiling that was passed, in KiB — only for the two refusals of size */
  constructor(
    readonly refusal: BuilderAttachmentRefusal,
    readonly path: string,
    limitKib: number | null = null,
  ) {
    super(`attachment refused (${refusal}): ${path}`, {
      file: path,
      ...(limitKib === null ? {} : { limit: limitKib }),
    });
    this.code = REFUSALS[refusal].code;
    this.messageKey = REFUSALS[refusal].messageKey;
  }
}
