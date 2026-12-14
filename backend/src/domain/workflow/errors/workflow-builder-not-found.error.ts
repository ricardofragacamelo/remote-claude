import { DomainError } from '@domain/shared';

/**
 * A conversation with the workflow assistant that is not there for whoever asks — another person's,
 * or one a restart forgot (plan 38, S-38, S-58): `404`, never saying it exists.
 */
export class WorkflowBuilderNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_NOT_FOUND';
  readonly messageKey = 'workflow.error.builderNotFound';

  constructor(readonly conversationId: string) {
    super(`no assistant conversation ${conversationId}`, {});
  }
}
