import { DomainError } from '@domain/shared';

/** One input of a manual run that does not fit: which, and which rule it broke. */
export interface WorkflowInputProblem {
  readonly field: string;
  /** `required`, `unknown`, or the type it should have been (`number`, `enum`…). */
  readonly rule: string;
}

/**
 * The inputs of a manual run do not fit what the workflow declares — `400`, each field in `details`
 * (plan 32, S-78). Of the domain, as `INVALID_INPUT` is everywhere a use case finds it: `application/`
 * never reaches into `shared/`.
 */
export class WorkflowInputsInvalidError extends DomainError {
  readonly code = 'INVALID_INPUT';
  readonly messageKey = 'workflow.error.inputsInvalid';

  constructor(readonly details: readonly WorkflowInputProblem[]) {
    super(`the inputs of a manual run do not fit in ${String(details.length)} field(s)`);
  }
}
