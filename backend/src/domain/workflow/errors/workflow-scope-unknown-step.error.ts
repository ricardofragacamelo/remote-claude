import { DomainError } from '@domain/shared';

/** The data scope of a step the text does not have (plan 42, B-04, S-28): `422`, naming the step. */
export class WorkflowScopeUnknownStepError extends DomainError {
  readonly code = 'WORKFLOW_SCOPE_UNKNOWN_STEP';
  readonly messageKey = 'workflow.error.scopeUnknownStep';

  constructor(readonly step: string) {
    super(`scope of unknown step ${step}`, { step });
  }
}
