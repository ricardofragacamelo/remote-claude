import { DomainError } from '@domain/shared';

/**
 * A control of a batch that does not apply to where it stands (plan 34, S-94, S-95) — skipping one
 * that runs, repeating one while the run goes: `409`, naming the state of the batch and the control.
 */
export class WorkflowItemStateConflictError extends DomainError {
  readonly code = 'WORKFLOW_ITEM_STATE_CONFLICT';
  readonly messageKey = 'workflow.error.itemStateConflict';

  constructor(
    readonly runId: string,
    readonly index: number,
    readonly status: string,
    readonly control: string,
  ) {
    super(`run ${runId}: batch ${String(index)} is ${status}, ${control} does not apply`, {
      index,
      status,
      control,
    });
  }
}
