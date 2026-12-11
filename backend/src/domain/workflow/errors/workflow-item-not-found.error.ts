import { DomainError } from '@domain/shared';

/** A batch the run does not have, by its place (plan 34, S-98): `404`. */
export class WorkflowItemNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_ITEM_NOT_FOUND';
  readonly messageKey = 'workflow.error.itemNotFound';

  constructor(
    readonly runId: string,
    readonly index: number,
  ) {
    super(`run ${runId} has no batch ${String(index)}`, { index });
  }
}
