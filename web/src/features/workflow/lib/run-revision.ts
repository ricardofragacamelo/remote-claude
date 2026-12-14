import type { WorkflowRun } from '@remote-claude/contracts';

/**
 * What the screen holds of a run, as one text (plan 36, B-23): it changes when the run, a step, a
 * batch or a remediation moves — what the drawing of the run reads its graph again on.
 */
export function runRevision(run: WorkflowRun): string {
  const steps = run.steps.map((step) => `${String(step.seq)}:${step.status}`).join(',');
  const items = (run.items ?? []).map((item) => `${String(item.index)}:${item.status}`).join(',');
  return [
    run.status,
    String(run.workflow.version),
    steps,
    items,
    String(run.remediations.length),
  ].join('|');
}
