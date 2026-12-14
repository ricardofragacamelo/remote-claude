import { DomainError } from '@domain/shared';

/** A request to the assistant while it still answers the one before (plan 38, D-12, S-54): `409`. */
export class WorkflowBuilderBusyError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_BUSY';
  readonly messageKey = 'workflow.error.builderBusy';

  constructor(readonly conversationId: string) {
    super(`assistant conversation ${conversationId} is still answering`, {});
  }
}
