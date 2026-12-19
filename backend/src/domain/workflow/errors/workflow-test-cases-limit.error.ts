import { DomainError } from '@domain/shared';

/** The workflow has the most test cases it may (plan 42, D-04, S-34): `409`, with the ceiling. */
export class WorkflowTestCasesLimitError extends DomainError {
  readonly code = 'WORKFLOW_TEST_CASES_LIMIT';
  readonly messageKey = 'workflow.error.testCasesLimit';

  constructor(readonly limit: number) {
    super(`workflow has ${String(limit)} test cases already`, { limit });
  }
}
