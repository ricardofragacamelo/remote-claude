import { DomainError } from '@domain/shared';

/** A test case that is not the caller's — another person's answers the same (plan 42, S-32): `404`. */
export class WorkflowTestCaseNotFoundError extends DomainError {
  readonly code = 'WORKFLOW_TEST_CASE_NOT_FOUND';
  readonly messageKey = 'workflow.error.testCaseNotFound';

  constructor(readonly caseId: string) {
    super(`test case ${caseId} not found`, {});
  }
}
