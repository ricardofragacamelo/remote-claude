import { describe, expect, it } from 'vitest';

import { TEST_CASES_LIMIT, WorkflowTestCases } from '@application/workflow';
import type {
  StoredTestCase,
  TestCaseFields,
  TestCaseWrite,
  WorkflowDefinitions,
  WorkflowInstallation,
  WorkflowTestCaseStore,
  WorkflowValidator,
} from '@application/workflow';
import type { PatternMatcher } from '@domain/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

/** The cases in memory, with the ceiling and the unique name of the table. */
class MemoryCases implements WorkflowTestCaseStore {
  readonly rows: StoredTestCase[] = [];

  list(workflowId: string): Promise<readonly StoredTestCase[]> {
    return Promise.resolve(
      this.rows
        .filter((row) => row.workflowId === workflowId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  create(testCase: StoredTestCase, limit: number): Promise<TestCaseWrite> {
    const mine = this.rows.filter((row) => row.workflowId === testCase.workflowId);
    if (mine.length >= limit) {
      return Promise.resolve({ kind: 'limit' });
    }
    if (mine.some((row) => row.name === testCase.name)) {
      return Promise.resolve({ kind: 'nameTaken' });
    }
    this.rows.push(testCase);
    return Promise.resolve({ kind: 'written', testCase });
  }

  change(): Promise<TestCaseWrite> {
    return Promise.resolve({ kind: 'missing' });
  }

  remove(): Promise<boolean> {
    return Promise.resolve(false);
  }
}

const FIELDS: TestCaseFields = {
  name: 'case',
  inputs: {},
  choices: [],
  failures: [],
  from: null,
  expectedPath: null,
};

function cases(
  store: MemoryCases,
  matcher: PatternMatcher = { test: () => true } as unknown as PatternMatcher,
): WorkflowTestCases {
  let id = 0;
  const definitions = {
    read: () => Promise.resolve({ latest: { number: 1 } }),
  } as unknown as WorkflowDefinitions;
  const validator = {
    read: (text: string) => ({ definition: definitionOf(text).definition }),
  } as unknown as WorkflowValidator;
  return new WorkflowTestCases(
    definitions,
    store,
    validator,
    { matcher } as unknown as WorkflowInstallation,
    {
      next: () => {
        id += 1;
        return `id-${String(id)}`;
      },
    },
    { now: () => new Date(0) },
  );
}

describe('the test cases of a workflow — plan 42, B-05', () => {
  it('keeps the cases an import brings up to the ceiling, then stops — S-40', async () => {
    const store = new MemoryCases();
    const brought = Array.from({ length: TEST_CASES_LIMIT + 3 }, (_, index) => ({
      ...FIELDS,
      name: `c${String(index)}`,
    }));

    expect(await cases(store).adopt('w', 'u', brought)).toBe(TEST_CASES_LIMIT);
    expect(store.rows).toHaveLength(TEST_CASES_LIMIT);
  });

  it('answers a case gone with not found on a change and a removal — S-32', async () => {
    const use = cases(new MemoryCases());

    await expect(use.change('w', 'u', 'gone', FIELDS)).rejects.toMatchObject({
      code: 'WORKFLOW_TEST_CASE_NOT_FOUND',
    });
    await expect(use.remove('w', 'u', 'gone')).rejects.toMatchObject({
      code: 'WORKFLOW_TEST_CASE_NOT_FOUND',
    });
  });

  it('lets an error that is no refusal of the test go through', async () => {
    const store = new MemoryCases();
    const broken = {
      test: () => {
        throw new Error('the matcher broke');
      },
    } as unknown as PatternMatcher;
    await cases(store).create('w', 'u', FIELDS);
    const text = workflowText(`steps:
  ask:
    action: notify
    message: m
    next:
      - when: { workflow.name: { matches: 'T.*' } }
        goto: end`);

    await expect(cases(store, broken).runAll('w', 'u', text)).rejects.toThrow('the matcher broke');
  });
});
