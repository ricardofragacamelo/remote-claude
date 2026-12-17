import { DomainError } from '@domain/shared';

/** Handing a conversation to a workflow when it has one already (plan 41, D-06, S-38): `409`. */
export class WorkflowBuilderAlreadyBoundError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_ALREADY_BOUND';
  readonly messageKey = 'workflow.error.builderAlreadyBound';

  constructor(readonly conversationId: string) {
    super(`assistant conversation ${conversationId} has a workflow already`, {});
  }
}
