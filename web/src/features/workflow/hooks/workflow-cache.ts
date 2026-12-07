import type { QueryClient } from '@tanstack/react-query';
import type {
  WorkflowRun,
  WorkflowRunPagePayload,
  WorkflowRunRemediation,
  WorkflowRunStep,
  WorkflowRunSummary,
} from '@remote-claude/contracts';

import { withStep } from '../lib/run-state';
import { workflowKeys } from '../lib/workflow-keys';

/** A run of the lists, as the watch says it now — added to the top when it is new (S-198). */
export function applyRun(client: QueryClient, run: WorkflowRunSummary): void {
  client.setQueriesData<WorkflowRunPagePayload>(
    { queryKey: [...workflowKeys.runs(), 'list'] },
    (page) => {
      if (page === undefined) {
        return page;
      }
      const known = page.items.some((item) => item.id === run.id);
      return {
        ...page,
        items: known
          ? page.items.map((item) => (item.id === run.id ? run : item))
          : [run, ...page.items],
      };
    },
  );
  client.setQueryData<WorkflowRun>(workflowKeys.run(run.id), (open) =>
    open === undefined
      ? open
      : {
          ...open,
          status: run.status as WorkflowRun['status'],
          position: run.position,
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
          durationMs: run.durationMs,
          cost: run.cost,
          sessions: run.sessions,
        },
  );
}

/** A step of the open run, in its place — nothing else of the run is read again (S-186, S-187). */
export function applyStep(client: QueryClient, runId: string, step: WorkflowRunStep): void {
  client.setQueryData<WorkflowRun>(workflowKeys.run(runId), (open) =>
    open === undefined ? open : { ...open, steps: withStep(open.steps, step) },
  );
}

/** A control or a remediation applied — on another screen too (S-204). */
export function applyRemediation(
  client: QueryClient,
  runId: string,
  remediation: WorkflowRunRemediation,
): void {
  client.setQueryData<WorkflowRun>(workflowKeys.run(runId), (open) => {
    if (open === undefined) {
      return open;
    }
    const known = open.remediations.some(
      (entry) => entry.at === remediation.at && entry.action === remediation.action,
    );
    return known ? open : { ...open, remediations: [...open.remediations, remediation] };
  });
}

/** Everything the watch kept live, read again — the socket came back, or a frame was lost. */
export function reloadAll(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: workflowKeys.all });
}
