import { DomainError } from '@domain/shared';

/**
 * An answer to a decision that came with an imported run (plan 33, B-16): the run is history, and
 * so is the decision — `409`, with the code of an imported run, which is what the client explains.
 */
export class DecisionOfImportedRunError extends DomainError {
  readonly code = 'WORKFLOW_RUN_IMPORTED';
  readonly messageKey = 'workflow.error.runImported';

  constructor(readonly decisionId: string) {
    super(`decision ${decisionId} came with an imported run and takes no answer`);
  }
}
