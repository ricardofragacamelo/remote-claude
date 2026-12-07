import { DomainError } from '@domain/shared';

/** A manual run held by the global switch, with the queue of the workflow full — `409` (D-18). */
export class WorkflowHeldQueueFullError extends DomainError {
  readonly code = 'WORKFLOW_HELD_QUEUE_FULL';
  readonly messageKey = 'workflow.error.heldQueueFull';

  constructor(
    readonly workflowId: string,
    readonly max: number,
  ) {
    super(`workflow ${workflowId} holds ${String(max)} triggers already`, { max });
  }
}
