import { useCallback, useState } from 'react';
import type { WorkflowDryRun, WorkflowDryRunChoice } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { dryRunWorkflow } from '../services/workflow-editor.service';

/** What a test is asked with (plan 42, D-01): the inputs, the step it begins at, the steps that fail. */
export interface DryRunAsk {
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly from: string | null;
  readonly failures: readonly string[];
}

/** The last test asked, with the answers given since — what "Save as a case" keeps (B-12). */
export interface DryRunAsked extends DryRunAsk {
  readonly choices: readonly WorkflowDryRunChoice[];
}

/** Where a test is: never asked, in flight, answered, or refused. */
export interface DryRunState {
  readonly result: WorkflowDryRun | null;
  readonly error: AppError | null;
  readonly busy: boolean;
  readonly asked: DryRunAsked | null;
  /** Tests [text] with [ask], the answers given before forgotten. */
  run(text: string, ask: DryRunAsk): void;
  /** Tests [text] again with an ask and its answers — a test case opened (B-12). */
  replay(text: string, asked: DryRunAsked): void;
  /** The answer where the test stopped — a branch, a value, a remediation —; it goes on (D-02). */
  choose(choice: WorkflowDryRunChoice): void;
  /** "Always the first": the test goes to the end without stopping. */
  first(): void;
}

function failureOf(failure: unknown): AppError {
  return failure instanceof AppError
    ? failure
    : new AppError('INTERNAL', 'common.error.unexpected', 'unknown');
}

/**
 * The test of the editor (plan 36, B-21; plan 42, B-11): the text on screen — saved or not (D-13) —
 * with the inputs of the form, from a step and with failures simulated; a stop is answered by a
 * branch, a value or a remediation, kept for the next asks, or by "always the first" (S-100). Logged
 * without the text nor the inputs.
 */
export function useDryRun(workflowId: string): DryRunState {
  const [result, setResult] = useState<WorkflowDryRun | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ text: string; asked: DryRunAsked } | null>(null);

  const ask = useCallback(
    (text: string, asked: DryRunAsked, firstBranch: boolean) => {
      setBusy(true);
      setLast({ text, asked });
      logger.debug(
        {
          op: 'workflowEditor.dryRun',
          workflowId,
          choices: asked.choices.length,
          from: asked.from,
          failures: asked.failures.length,
          firstBranch,
        },
        'testing the flow',
      );
      dryRunWorkflow(workflowId, {
        yaml: text,
        version: null,
        inputs: asked.inputs,
        choices: [...asked.choices],
        firstBranch,
        from: asked.from,
        failures: [...asked.failures],
      }).then(
        (answer) => {
          setResult(answer);
          setError(null);
          setBusy(false);
        },
        (failure: unknown) => {
          setError(failureOf(failure));
          setBusy(false);
        },
      );
    },
    [workflowId],
  );

  return {
    result,
    error,
    busy,
    asked: last?.asked ?? null,
    run: (text, asked) => {
      ask(text, { ...asked, choices: [] }, false);
    },
    replay: (text, asked) => {
      ask(text, asked, false);
    },
    choose: (choice) => {
      if (last !== null) {
        ask(last.text, { ...last.asked, choices: [...last.asked.choices, choice] }, false);
      }
    },
    first: () => {
      if (last !== null) {
        ask(last.text, last.asked, true);
      }
    },
  };
}
