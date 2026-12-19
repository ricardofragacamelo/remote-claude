import { DomainError } from '@domain/shared';

/** Another test case of the workflow has the name (plan 42, S-33, S-39): `409`, naming it. */
export class WorkflowTestCaseNameTakenError extends DomainError {
  readonly code = 'WORKFLOW_TEST_CASE_NAME_TAKEN';
  readonly messageKey = 'workflow.error.testCaseNameTaken';

  constructor(readonly taken: string) {
    super('test case name taken', { name: taken });
  }
}
