import { DomainError } from '@domain/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import {
  dryRun,
  WorkflowInvalidError,
  WorkflowTestCaseNameTakenError,
  WorkflowTestCaseNotFoundError,
  WorkflowTestCasesLimitError,
} from '@domain/workflow';
import type { DryRunResult, WorkflowDefinition } from '@domain/workflow';
import type { WorkflowDefinitions } from './workflow-definitions.use-cases';
import type { WorkflowInstallation } from './ports/workflow-installation.port';
import type {
  StoredTestCase,
  TestCaseFields,
  TestCaseWrite,
  WorkflowTestCaseStore,
} from './ports/workflow-test-cases.port';
import type { WorkflowValidator } from './validate-workflow';
import { dryRunRequestOf } from './workflow-dry-runs';

/** The most test cases a workflow may have (D-04). */
export const TEST_CASES_LIMIT = 50;

/** Where a case left the way it expected: the place, the step expected and the step taken. */
export interface TestCaseDivergence {
  readonly index: number;
  readonly expected: string | null;
  readonly actual: string | null;
}

/** What running one case over a text came to (B-05). */
export interface TestCaseResult {
  readonly caseId: string;
  readonly name: string;
  readonly outcome: 'passed' | 'diverged' | 'needsValue' | 'error';
  readonly path: readonly string[];
  readonly divergence: TestCaseDivergence | null;
  readonly messageKey: string | null;
  readonly params: Readonly<Record<string, unknown>> | null;
}

/** The first place two ways part, or `null` when they are the same way. */
export function divergenceOf(
  expected: readonly string[],
  actual: readonly string[],
): TestCaseDivergence | null {
  const longest = Math.max(expected.length, actual.length);
  for (let index = 0; index < longest; index += 1) {
    if (expected[index] !== actual[index]) {
      return { index, expected: expected[index] ?? null, actual: actual[index] ?? null };
    }
  }
  return null;
}

/** [name], or — when another case has it — `name (2)`, `name (3)`…, cut to fit 80 characters. */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  for (let number = 1; ; number += 1) {
    const suffix = number === 1 ? '' : ` (${String(number)})`;
    const candidate = `${name.slice(0, 80 - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }
}

/** What [result] says of [testCase]: passed, another way, or a question it stopped at. */
function verdictOf(
  testCase: StoredTestCase,
  result: DryRunResult,
): Pick<TestCaseResult, 'outcome' | 'path' | 'divergence'> {
  const path = result.path.map((step) => step.step);
  if (result.status === 'pending') {
    return { outcome: 'needsValue', path, divergence: null };
  }
  const divergence =
    testCase.expectedPath === null ? null : divergenceOf(testCase.expectedPath, path);
  return { outcome: divergence === null ? 'passed' : 'diverged', path, divergence };
}

/**
 * The test cases of a workflow (plan 42, B-05, D-04): kept by name, the owner's only — another
 * person's answers `404`, as one that does not exist (S-32) —, at most 50, and run all at once over
 * the text on the editor, each a dry-run with its inputs, its answers, its failures and its start.
 * Running them changes nothing: the same text, the same results (S-38).
 */
export class WorkflowTestCases {
  constructor(
    private readonly definitions: WorkflowDefinitions,
    private readonly store: WorkflowTestCaseStore,
    private readonly validator: WorkflowValidator,
    private readonly installation: WorkflowInstallation,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async list(workflowId: string, userId: string): Promise<readonly StoredTestCase[]> {
    await this.definitions.read(workflowId, userId);
    return this.store.list(workflowId);
  }

  /**
   * @throws {WorkflowNotFoundError}
   * @throws {WorkflowTestCaseNameTakenError}
   * @throws {WorkflowTestCasesLimitError}
   */
  async create(
    workflowId: string,
    userId: string,
    fields: TestCaseFields,
  ): Promise<StoredTestCase> {
    await this.definitions.read(workflowId, userId);
    const now = this.clock.now();
    const written = await this.store.create(
      { ...fields, id: this.ids.next(), workflowId, userId, createdAt: now, updatedAt: now },
      TEST_CASES_LIMIT,
    );
    return this.writtenOf(written, fields, '');
  }

  /**
   * @throws {WorkflowNotFoundError}
   * @throws {WorkflowTestCaseNotFoundError}
   * @throws {WorkflowTestCaseNameTakenError}
   */
  async change(
    workflowId: string,
    userId: string,
    caseId: string,
    fields: TestCaseFields,
  ): Promise<StoredTestCase> {
    await this.definitions.read(workflowId, userId);
    const written = await this.store.change(workflowId, caseId, fields, this.clock.now());
    return this.writtenOf(written, fields, caseId);
  }

  /**
   * @throws {WorkflowNotFoundError}
   * @throws {WorkflowTestCaseNotFoundError}
   */
  async remove(workflowId: string, userId: string, caseId: string): Promise<void> {
    await this.definitions.read(workflowId, userId);
    if (!(await this.store.remove(workflowId, caseId))) {
      throw new WorkflowTestCaseNotFoundError(caseId);
    }
  }

  /**
   * The cases an imported file brought, kept on [workflowId] (S-40): a name another case has gets a
   * suffix — `name (2)` —, and what passes the ceiling is left out. How many were kept.
   */
  async adopt(
    workflowId: string,
    userId: string,
    cases: readonly TestCaseFields[],
  ): Promise<number> {
    const taken = new Set((await this.store.list(workflowId)).map((testCase) => testCase.name));
    let kept = 0;
    for (const testCase of cases) {
      const name = freeName(testCase.name, taken);
      const now = this.clock.now();
      const written = await this.store.create(
        {
          ...testCase,
          name,
          id: this.ids.next(),
          workflowId,
          userId,
          createdAt: now,
          updatedAt: now,
        },
        TEST_CASES_LIMIT,
      );
      if (written.kind !== 'written') {
        break;
      }
      taken.add(name);
      kept += 1;
    }
    return kept;
  }

  /**
   * Every case of the workflow over [text], in the order of their names (S-35…S-38).
   *
   * @throws {WorkflowNotFoundError}
   * @throws {WorkflowInvalidError} the text does not read as a workflow
   */
  async runAll(
    workflowId: string,
    userId: string,
    text: string,
  ): Promise<readonly TestCaseResult[]> {
    const workflow = await this.definitions.read(workflowId, userId);
    const read = this.validator.read(text);
    if (read === null) {
      throw new WorkflowInvalidError(workflowId, workflow.latest.number, 1);
    }
    const cases = await this.store.list(workflowId);
    return cases.map((testCase) => this.runOne(testCase, read.definition));
  }

  private runOne(testCase: StoredTestCase, definition: WorkflowDefinition): TestCaseResult {
    const named = { caseId: testCase.id, name: testCase.name };
    try {
      const result = dryRun(
        definition,
        dryRunRequestOf({ ...testCase, firstBranch: false }, definition, this.installation.matcher),
      );
      return { ...named, ...verdictOf(testCase, result), messageKey: null, params: null };
    } catch (error) {
      // A case the text no longer fits — a step gone, inputs that changed, a loop past the ceiling.
      if (error instanceof DomainError) {
        return {
          ...named,
          outcome: 'error',
          path: [],
          divergence: null,
          messageKey: error.messageKey,
          params: { ...error.params },
        };
      }
      throw error;
    }
  }

  private writtenOf(
    written: TestCaseWrite,
    fields: TestCaseFields,
    caseId: string,
  ): StoredTestCase {
    switch (written.kind) {
      case 'written':
        return written.testCase;
      case 'limit':
        throw new WorkflowTestCasesLimitError(TEST_CASES_LIMIT);
      case 'nameTaken':
        throw new WorkflowTestCaseNameTakenError(fields.name);
      default:
        throw new WorkflowTestCaseNotFoundError(caseId);
    }
  }
}
