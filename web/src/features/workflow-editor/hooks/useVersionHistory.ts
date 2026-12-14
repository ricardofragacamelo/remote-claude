import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkflowDetailPayload, WorkflowVersionListPayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import {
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

/** The text of one version — `null` while it is read. */
export function useVersionText(workflowId: string, version: number): string | null {
  const query = useQuery({
    queryKey: ['workflows', 'detail', workflowId, 'version', version],
    queryFn: () => fetchWorkflowVersion(workflowId, version),
    staleTime: Number.POSITIVE_INFINITY,
  });
  return query.data?.source ?? null;
}
