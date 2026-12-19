import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { ManualRunDialog } from '@/features/workflow';
import { useAgentDirectory } from '../hooks/useAgentDirectory';
import { useEstimate, useEstimatedPath } from '../hooks/useStepStats';
import { CostEstimate } from './CostEstimate';

/** The estimate of a run with [inputs]: the way a test takes, by the history (plan 42, B-17). */
function RunEstimate({
  workflowId,
  text,
  inputs,
}: {
  readonly workflowId: string;
  readonly text: string;
  readonly inputs: Readonly<Record<string, unknown>>;
}): React.JSX.Element | null {
  const directory = useAgentDirectory(text);
  const path = useEstimatedPath(workflowId, text, inputs);
  return <CostEstimate state={useEstimate(workflowId, text, path, directory)} />;
}

/**
 * The form of a run started from the editor (plan 42, B-15, D-11): the manual run of the list — the
 * inputs, the refusal said in it (S-97), one run per click (S-98) — with the estimate of its cost.
 */
export function RunForm({
  workflow,
  text,
  onStarted,
  onClose,
}: {
  readonly workflow: WorkflowDetailPayload;
  readonly text: string;
  onStarted(runId: string): void;
  onClose(): void;
}): React.JSX.Element {
  return (
    <ManualRunDialog
      workflowId={workflow.id}
      name={workflow.name}
      inputs={workflow.outline?.inputs ?? []}
      onStarted={onStarted}
      onClose={onClose}
      estimate={(inputs) => <RunEstimate workflowId={workflow.id} text={text} inputs={inputs} />}
    />
  );
}

/** The estimate of the way the last test went (plan 42, B-17): under the form of the test. */
export function TestEstimate({
  workflowId,
  text,
  path,
}: {
  readonly workflowId: string;
  readonly text: string;
  readonly path: readonly string[] | null;
}): React.JSX.Element | null {
  const directory = useAgentDirectory(text);
  const state = useEstimate(workflowId, text, path, directory);
  return path === null ? null : <CostEstimate state={state} />;
}
