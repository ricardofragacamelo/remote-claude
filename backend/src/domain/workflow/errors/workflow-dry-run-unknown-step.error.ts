import { DomainError } from '@domain/shared';

/**
 * A dry-run asked to begin at (`from`) or to fail (`failures`) a step the text does not have (plan 42,
 * B-03, S-14, S-20): `422`, naming the step.
 */
export class WorkflowDryRunUnknownStepError extends DomainError {
  readonly code = 'WORKFLOW_DRY_RUN_UNKNOWN_STEP';
  readonly messageKey = 'workflow.error.dryRunUnknownStep';

  constructor(readonly step: string) {
    super(`dry-run names unknown step ${step}`, { step });
  }
}
