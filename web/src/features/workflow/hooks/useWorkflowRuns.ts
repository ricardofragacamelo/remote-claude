import { useCallback, useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import type {
  WorkflowRun,
  WorkflowRunControlPayload,
  WorkflowRunPagePayload,
  WorkflowRunStartedPayload,
  WorkflowRunSummary,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { activeFirst, ACTIVE_STATUSES } from '../lib/run-state';
import { workflowKeys } from '../lib/workflow-keys';
import {
  controlItem,
  controlRun,
  fetchRun,
  fetchRunText,
  fetchRuns,
  guideRun,
  remedyRun,
  startWorkflowRun,
} from '../services/workflow.service';
import type {
  GuidanceTarget,
  ItemControl,
  RemedyRequest,
  RunControl,
  RunFilters,
} from '../services/workflow.service';
import { applyRun } from './workflow-cache';
import { useWorkflowFeed } from './useWorkflowFeed';

/** The runs of the user under [filters], live, the active ones first (S-197, S-198). */
export function useWorkflowRuns(filters: RunFilters) {
  useWorkflowFeed();
  const page = useQuery<WorkflowRunPagePayload, AppError>({
    queryKey: workflowKeys.runList(filters),
    queryFn: () => fetchRuns(filters, null),
    refetchOnWindowFocus: true,
  });
  const runs = useMemo(() => {
    const matching = (page.data?.items ?? []).filter(
      (run) =>
        (filters.status === undefined || run.status === filters.status) &&
        (filters.workflowId === undefined || run.workflowId === filters.workflowId) &&
        (filters.origin === undefined || run.origin === filters.origin),
    );
    return activeFirst(matching);
  }, [page.data, filters.status, filters.workflowId, filters.origin]);

  const retry = useCallback(() => {
    void page.refetch();
  }, [page]);

  return { runs, isLoading: page.isLoading, error: page.error, retry };
}

/** How many runs are in the engine's hands — what the status bar says (S-207). */
export function useActiveRuns(): readonly WorkflowRunSummary[] {
  return useWorkflowRuns({}).runs.filter((run) => ACTIVE_STATUSES.has(run.status));
}

/** One run, whole, live: the steps applied as they come, read again after a reconnect (S-186). */
export function useWorkflowRun(id: string) {
  useWorkflowFeed();
  return useQuery<WorkflowRun, AppError>({
    queryKey: workflowKeys.run(id),
    queryFn: () => fetchRun(id),
    refetchOnWindowFocus: true,
  });
}

/** The run@1 text of a run, read when the tab is opened (S-202). */
export function useRunText(id: string, enabled: boolean) {
  return useQuery<string, AppError>({
    queryKey: workflowKeys.runText(id),
    queryFn: () => fetchRunText(id),
    enabled,
  });
}

/** A run by hand, of one workflow (B-37) — the lists read again once it was admitted. */
export function useStartRun(workflowId: string) {
  const client = useQueryClient();
  return useMutation<WorkflowRunStartedPayload, AppError, Readonly<Record<string, unknown>>>({
    mutationFn: (inputs) => startWorkflowRun(workflowId, inputs),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: workflowKeys.all });
    },
  });
}

/** A control of one batch, as a screen asks for it (plan 34, B-17). */
export interface ItemControlRequest {
  readonly index: number;
  readonly control: ItemControl;
  readonly revertCommit?: boolean;
}

/** What can be done to a run — its controls, its remediations, guidance, its batches (S-201, S-203). */
export interface RunControls {
  readonly control: UseMutationResult<WorkflowRunControlPayload, AppError, RunControl>;
  readonly remedy: UseMutationResult<WorkflowRunControlPayload, AppError, RemedyRequest>;
  readonly guide: UseMutationResult<
    WorkflowRunControlPayload,
    AppError,
    { readonly text: string; readonly target: GuidanceTarget }
  >;
  readonly item: UseMutationResult<WorkflowRunControlPayload, AppError, ItemControlRequest>;
}

export function useRunControls(id: string): RunControls {
  const client = useQueryClient();
  const settled = (answer: WorkflowRunControlPayload): void => {
    applyRun(client, answer.run);
    void client.invalidateQueries({ queryKey: workflowKeys.run(id) });
  };

  // A refusal says the run moved on without this screen — read it again (S-191).
  const refused = (): void => {
    void client.invalidateQueries({ queryKey: workflowKeys.run(id) });
  };

  return {
    control: useMutation({ mutationFn: (verb) => controlRun(id, verb), onSuccess: settled }),
    remedy: useMutation({
      mutationFn: (remedy) => remedyRun(id, remedy),
      onSuccess: settled,
      onError: refused,
    }),
    guide: useMutation({
      mutationFn: ({ text, target }) => guideRun(id, text, target),
      onSuccess: settled,
    }),
    item: useMutation({
      mutationFn: ({ index, control, revertCommit }) =>
        controlItem(id, index, control, revertCommit === true),
      onSuccess: settled,
      onError: refused,
    }),
  };
}
