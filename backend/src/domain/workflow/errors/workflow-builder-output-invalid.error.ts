import { DomainError } from '@domain/shared';

/**
 * The assistant answered in a form that does not match its schema (plan 38, S-40) — what a `failed`
 * turn says; never thrown at a route, but its status says what it is: the agent's answer, bad.
 */
export class WorkflowBuilderOutputInvalidError extends DomainError {
  readonly code = 'WORKFLOW_BUILDER_OUTPUT_INVALID';
  readonly messageKey = 'workflow.error.builderOutputInvalid';

  constructor() {
    super('the assistant answered outside its schema', {});
  }
}
