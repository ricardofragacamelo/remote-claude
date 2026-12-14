import { DomainError } from '@domain/shared';

/** Why the session of an assistant conversation ended (plan 38, S-56). */
export type WorkflowBuilderEndedReason = 'closed' | 'idle' | 'failed';

/** A request to an assistant conversation whose session ended (plan 38, S-56): `409`. */
export class WorkflowBuilderEndedError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_ENDED';
  readonly messageKey = 'workflow.error.builderEnded';

  constructor(
    readonly conversationId: string,
    readonly reason: WorkflowBuilderEndedReason,
  ) {
    super(`assistant conversation ${conversationId} ended (${reason})`, { reason });
  }
}
