import type { DryRunChoice } from '../workflow-dry-runs';

/** A test case as a person writes it (plan 42, D-04): the whole of it is sent on a change. */
export interface TestCaseFields {
  readonly name: string;
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly choices: readonly DryRunChoice[];
  readonly failures: readonly string[];
  readonly from: string | null;
  readonly expectedPath: readonly string[] | null;
}

/** A test case kept: of a workflow and its owner, never of a version. */
export interface StoredTestCase extends TestCaseFields {
  readonly id: string;
  readonly workflowId: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** What writing a case came to: written, or refused by the ceiling or by a name another one has. */
export type TestCaseWrite =
  | { readonly kind: 'written'; readonly testCase: StoredTestCase }
  | { readonly kind: 'limit' }
  | { readonly kind: 'nameTaken' }
  | { readonly kind: 'missing' };

/**
 * `workflow_test_cases` (plan 42, B-05). A create counts the cases of the workflow with its row
 * locked, so two creates at the ceiling never both pass; the unique `(workflow_id, name)` answers a
 * name another tab took at the same time (S-39).
 */
export interface WorkflowTestCaseStore {
  /** The cases of [workflowId], by name. */
  list(workflowId: string): Promise<readonly StoredTestCase[]>;
  create(testCase: StoredTestCase, limit: number): Promise<TestCaseWrite>;
  /** `missing` when the workflow has no such case. */
  change(
    workflowId: string,
    caseId: string,
    fields: TestCaseFields,
    at: Date,
  ): Promise<TestCaseWrite>;
  remove(workflowId: string, caseId: string): Promise<boolean>;
}

export const WORKFLOW_TEST_CASES = Symbol('WorkflowTestCaseStore');
