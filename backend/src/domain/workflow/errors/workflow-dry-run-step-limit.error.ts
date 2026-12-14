import { DomainError } from '@domain/shared';

/**
 * A dry-run that went through its ceiling of steps without reaching an end — a loop with no way out
 * that a saved invalid text let through (plan 36, B-20, S-103): `422`, never a test that spins.
 */
export class WorkflowDryRunStepLimitError extends DomainError {
  readonly code = 'WORKFLOW_DRY_RUN_STEP_LIMIT';
  readonly messageKey = 'workflow.error.dryRunStepLimit';

  constructor(readonly limit: number) {
    super(`dry-run past ${String(limit)} steps`, { limit });
  }
}
