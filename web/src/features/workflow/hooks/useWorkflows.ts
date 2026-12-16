import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import type {
  WorkflowDetailPayload,
  WorkflowListPayload,
  WorkflowPausePayload,
  WorkflowVersion,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { workflowKeys } from '../lib/workflow-keys';
import {
  activateWorkflow,
  createWorkflow,
  deactivateWorkflow,
  fetchVersion,
  fetchWorkflow,
  fetchWorkflows,
  setWorkflowsPaused,
} from '../services/workflow.service';
import { useWorkflowFeed } from './useWorkflowFeed';

/** What the screen of the workflows reads and does (S-185). */
export interface WorkflowsState {
  readonly list: WorkflowListPayload | undefined;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  /** Reads the list again — "try again" (S-277). */
  retry(): void;
  readonly activate: UseMutationResult<
    WorkflowDetailPayload,
    AppError,
    { id: string; version: number; contentHash: string }
  >;
  readonly deactivate: UseMutationResult<void, AppError, string>;
  readonly pause: UseMutationResult<WorkflowPausePayload, AppError, boolean>;
}

/**
 * The workflows of the user, live: listed, turned on and off, and the global switch — the list read
 * again after each change (S-185). Calls are logged by the client, without content.
 */
export function useWorkflows(): WorkflowsState {
  useWorkflowFeed();
  const client = useQueryClient();
  const list = useQuery<WorkflowListPayload, AppError>({
    queryKey: workflowKeys.list(),
    queryFn: fetchWorkflows,
    refetchOnWindowFocus: true,
  });
  const changed = (op: string) => () => {
    logger.debug({ op }, 'workflows changed');
    void client.invalidateQueries({ queryKey: workflowKeys.all });
  };

  return {
    list: list.data,
    isLoading: list.isLoading,
    error: list.error,
    retry: () => {
      void list.refetch();
    },
    activate: useMutation({
      mutationFn: ({ id, version, contentHash }) => activateWorkflow(id, version, contentHash),
      onSuccess: changed('workflow.activate'),
    }),
    deactivate: useMutation({
      mutationFn: deactivateWorkflow,
      onSuccess: changed('workflow.deactivate'),
    }),
    pause: useMutation({ mutationFn: setWorkflowsPaused, onSuccess: changed('workflow.pause') }),
  };
}

/** "New workflow": one made from a text, the list read again (plan 36, D-50). */
export function useCreateWorkflow(): UseMutationResult<WorkflowDetailPayload, AppError, string> {
  const client = useQueryClient();
  return useMutation({
    mutationFn: createWorkflow,
    onSuccess: () => {
      logger.debug({ op: 'workflow.create' }, 'workflows changed');
      void client.invalidateQueries({ queryKey: workflowKeys.all });
    },
  });
}

/** One workflow, whole: its latest and its active version (S-189). */
export function useWorkflowDetail(id: string | null) {
  return useQuery<WorkflowDetailPayload, AppError>({
    queryKey: workflowKeys.detail(id ?? ''),
    queryFn: () => fetchWorkflow(id ?? ''),
    enabled: id !== null,
  });
}

/** One version of a workflow, with its text — the active one the review diffs against. */
export function useWorkflowVersion(id: string | null, version: number | null) {
  return useQuery<WorkflowVersion, AppError>({
    queryKey: workflowKeys.version(id ?? '', version ?? 0),
    queryFn: () => fetchVersion(id ?? '', version ?? 0),
    enabled: id !== null && version !== null,
  });
}
