import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  WorkflowActivationListPayload,
  WorkflowDetailPayload,
  WorkflowVersion,
  WorkflowVersionListPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import {
  fetchActivations,
  fetchWorkflowVersion,
  fetchWorkflowVersions,
  restoreWorkflowVersion,
} from '../services/workflow-editor.service';
import { editorKeys } from './useEditedWorkflow';

const historyKey = (id: string) => ['workflows', 'detail', id, 'history'] as const;

/** The versions of a workflow and the restore of one (plan 36, B-19). */
export function useVersionHistory(workflowId: string) {
  const client = useQueryClient();
  const list = useQuery<WorkflowVersionListPayload, AppError>({
    queryKey: historyKey(workflowId),
    queryFn: () => fetchWorkflowVersions(workflowId),
  });
  const restore = useMutation<WorkflowDetailPayload, AppError, number>({
    mutationFn: (version) => restoreWorkflowVersion(workflowId, version),
    onSuccess: (detail) => {
      client.setQueryData(editorKeys.workflow(workflowId), detail);
      void client.invalidateQueries({ queryKey: historyKey(workflowId) });
    },
  });
  return { list, restore };
}

/** One version, whole — its text and its graph; a version never changes, so it is read once. */
function useVersion(workflowId: string, version: number) {
  return useQuery<WorkflowVersion, AppError>({
    queryKey: ['workflows', 'detail', workflowId, 'version', version],
    queryFn: () => fetchWorkflowVersion(workflowId, version),
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** Two versions of a comparison, the older first — `null` while each is read (plan 42, B-19). */
export interface VersionPair {
  readonly before: WorkflowVersion | null;
  readonly after: WorkflowVersion | null;
  /** A side that could not be read (S-113). */
  readonly error: AppError | null;
}

export function useVersionPair(workflowId: string, pair: readonly [number, number]): VersionPair {
  const before = useVersion(workflowId, Math.min(...pair));
  const after = useVersion(workflowId, Math.max(...pair));
  return {
    before: before.data ?? null,
    after: after.data ?? null,
    error: before.error ?? after.error,
  };
}

/** The history of the activations (plan 42, B-21): the one on, and the one on before it. */
export function useActivations(workflowId: string) {
  return useQuery<WorkflowActivationListPayload, AppError>({
    queryKey: ['workflows', 'detail', workflowId, 'activations'],
    queryFn: () => fetchActivations(workflowId),
  });
}
