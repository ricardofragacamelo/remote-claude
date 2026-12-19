import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkflowTestCase, WorkflowTestCaseResult } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import {
  changeTestCase,
  createTestCase,
  fetchTestCases,
  removeTestCase,
  runTestCases,
} from '../services/workflow-editor.service';
import type { TestCaseBody } from '../services/workflow-editor.service';

/** A case as it is written: everything but what the backend gives it. */
export type TestCaseInput = TestCaseBody;

/** Why a change of a case was refused — a name taken, the ceiling (S-77, S-78). */
export type CaseRefusal = AppError;

/** A case as a change sends it: everything but what the backend gave it. */
export function caseInput(testCase: WorkflowTestCase): TestCaseInput {
  return {
    name: testCase.name,
    inputs: testCase.inputs,
    choices: testCase.choices,
    failures: testCase.failures,
    from: testCase.from,
    expectedPath: testCase.expectedPath,
  };
}

/** The cache of the cases of one workflow. */
export const testCaseKeys = {
  of: (workflowId: string) => ['workflowEditor', 'testCases', workflowId] as const,
};

/** The test cases of the workflow on the editor (plan 42, B-12). */
export interface TestCases {
  readonly cases: readonly WorkflowTestCase[];
  readonly limit: number;
  readonly loading: boolean;
  readonly error: AppError | null;
  /** The results of the last "Run all", by case. */
  readonly results: ReadonlyMap<string, WorkflowTestCaseResult>;
  /** "Run all" is on its way — a second click does nothing (S-80). */
  readonly running: boolean;
  readonly runError: AppError | null;
  /** Saves a new case; the refusal — a name taken, the ceiling — comes back to the form (S-77, S-78). */
  create(input: TestCaseInput): Promise<AppError | null>;
  change(id: string, input: TestCaseInput): Promise<AppError | null>;
  remove(id: string): Promise<AppError | null>;
  runAll(text: string): void;
}

function appError(failure: unknown): AppError {
  return failure instanceof AppError
    ? failure
    : new AppError('INTERNAL', 'common.error.unexpected', 'unknown');
}

/**
 * The cases of [workflowId] (plan 42, B-12, D-04): listed, saved, renamed and deleted — the list read
 * again after each change, without reloading the screen (S-79) — and "Run all" over the text on the
 * editor, one at a time (S-80). Logged with ids and counts, never the inputs nor the text.
 */
export function useTestCases(workflowId: string): TestCases {
  const client = useQueryClient();
  const listed = useQuery({
    queryKey: testCaseKeys.of(workflowId),
    queryFn: () => fetchTestCases(workflowId),
  });
  const [results, setResults] = useState<ReadonlyMap<string, WorkflowTestCaseResult>>(new Map());
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<AppError | null>(null);
  const inFlight = useRef(false);

  const written = async (write: () => Promise<unknown>, op: string): Promise<AppError | null> => {
    try {
      await write();
      logger.debug({ op: `workflowEditor.testCase.${op}`, workflowId }, 'test cases changed');
      return null;
    } catch (failure) {
      return appError(failure);
    } finally {
      void client.invalidateQueries({ queryKey: testCaseKeys.of(workflowId) });
    }
  };

  return {
    cases: listed.data?.cases ?? [],
    limit: listed.data?.limit ?? 50,
    loading: listed.isPending,
    error: listed.error === null ? null : appError(listed.error),
    results,
    running,
    runError,
    create: (input) => written(() => createTestCase(workflowId, input), 'create'),
    change: (id, input) => written(() => changeTestCase(workflowId, id, input), 'change'),
    remove: (id) => written(() => removeTestCase(workflowId, id), 'remove'),
    runAll: (text) => {
      if (inFlight.current) {
        return;
      }
      inFlight.current = true;
      setRunning(true);
      runTestCases(workflowId, text)
        .then(
          (answer) => {
            logger.debug(
              { op: 'workflowEditor.testCase.run', workflowId, cases: answer.results.length },
              'test cases run',
            );
            setResults(new Map(answer.results.map((result) => [result.caseId, result])));
            setRunError(null);
          },
          (failure: unknown) => {
            setRunError(appError(failure));
          },
        )
        .finally(() => {
          inFlight.current = false;
          setRunning(false);
        });
    },
  };
}
