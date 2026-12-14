import { useCallback, useState } from 'react';
import type { WorkflowDryRun, WorkflowDryRunChoice } from '@remote-claude/contracts';

import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { dryRunWorkflow } from '../services/workflow-editor.service';

/** Where a test is: never asked, in flight, answered, or refused. */
export interface DryRunState {
  readonly result: WorkflowDryRun | null;
  readonly error: AppError | null;
  readonly busy: boolean;
  /** Tests [text] with [inputs], keeping the branches chosen so far. */
  run(text: string, inputs: Readonly<Record<string, unknown>>): void;
  /** The branch the person picked where the test stopped — it goes on from there (D-12). */
  choose(choice: WorkflowDryRunChoice): void;
  /** "Always the first": the test goes to the end without stopping. */
  first(): void;
}

/**
 * The test of the editor (plan 36, B-21): the text on screen — saved or not (D-13) — with the inputs
 * of the form; a stop at a condition nobody decides is answered by a choice, kept for the next asks,
 * or by "always the first" (S-100). Logged without the text nor the inputs.
 */
export function useDryRun(workflowId: string): DryRunState {
  const [result, setResult] = useState<WorkflowDryRun | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{
    text: string;
    inputs: Readonly<Record<string, unknown>>;
  } | null>(null);
  const [choices, setChoices] = useState<readonly WorkflowDryRunChoice[]>([]);

  const ask = useCallback(
    (
      text: string,
      inputs: Readonly<Record<string, unknown>>,
      chosen: readonly WorkflowDryRunChoice[],
      firstBranch: boolean,
    ) => {
      setBusy(true);
      setLast({ text, inputs });
      setChoices(chosen);
      logger.debug(
        { op: 'workflowEditor.dryRun', workflowId, choices: chosen.length, firstBranch },
        'testing the flow',
      );
      dryRunWorkflow(workflowId, {
        yaml: text,
        version: null,
        inputs,
        choices: [...chosen],
        firstBranch,
      }).then(
        (answer) => {
          setResult(answer);
          setError(null);
          setBusy(false);
        },
        (failure: unknown) => {
          setError(
            failure instanceof AppError
              ? failure
              : new AppError('INTERNAL', 'common.error.unexpected', 'unknown'),
          );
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
    run: (text, inputs) => {
      ask(text, inputs, [], false);
    },
    choose: (choice) => {
      if (last !== null) {
        ask(last.text, last.inputs, [...choices, choice], false);
      }
    },
    first: () => {
      if (last !== null) {
        ask(last.text, last.inputs, choices, true);
      }
    },
  };
}
