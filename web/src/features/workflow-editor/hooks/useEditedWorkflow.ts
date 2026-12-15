import { useQuery } from '@tanstack/react-query';
import type {
  WorkflowActionsPayload,
  WorkflowDetailPayload,
  WorkflowPatternsPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import {
  fetchEditedWorkflow,
  fetchWorkflowActions,
  fetchWorkflowPatterns,
} from '../services/workflow-editor.service';

/** The query keys of the editor — under the workflow's own, so a change there reads this again. */
export const editorKeys = {
  workflow: (id: string) => ['workflows', 'detail', id, 'editor'] as const,
  actions: () => ['workflow-actions'] as const,
  patterns: () => ['workflow-patterns'] as const,
};

/**
 * The workflow the editor opens (plan 36, B-08): its latest version, with the graph of it. One that
 * is not the person's — or not at all — is `WORKFLOW_NOT_FOUND`, and the screen says so (S-34).
 */
export function useEditedWorkflow(id: string) {
  return useQuery<WorkflowDetailPayload, AppError>({
    queryKey: editorKeys.workflow(id),
    queryFn: () => fetchEditedWorkflow(id),
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/** The catalogue of actions — the same for the whole session of the page (plan 36, B-07). */
export function useActionCatalog() {
  return useQuery<WorkflowActionsPayload, AppError>({
    queryKey: editorKeys.actions(),
    queryFn: fetchWorkflowActions,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** The ready-made patterns of the palette — the same for the whole session of the page (plan 40, B-13). */
export function useWorkflowPatterns() {
  return useQuery<WorkflowPatternsPayload, AppError>({
    queryKey: editorKeys.patterns(),
    queryFn: fetchWorkflowPatterns,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
