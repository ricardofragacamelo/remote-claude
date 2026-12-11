import { skipToken, useQuery } from '@tanstack/react-query';
import type { WorkflowRunDiffPayload, WorkflowRunLogPayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { workflowKeys } from '../lib/workflow-keys';
import { fetchRunDiff, fetchRunLog } from '../services/workflow.service';

/** A log of a run, read when it is opened (plan 34, S-194) — `null` reads nothing. */
export function useRunLog(runId: string, name: string | null) {
  return useQuery<WorkflowRunLogPayload, AppError>({
    queryKey: workflowKeys.runLog(runId, name ?? ''),
    queryFn: name === null ? skipToken : () => fetchRunLog(runId, name),
    staleTime: Infinity,
  });
}

/**
 * The diff of a batch, or of the whole branch (`null`), read when it is opened (plan 34, S-182,
 * S-185) — `undefined` reads nothing.
 */
export function useRunDiff(runId: string, item: number | null | undefined) {
  return useQuery<WorkflowRunDiffPayload, AppError>({
    queryKey: workflowKeys.runDiff(runId, item ?? null),
    queryFn: item === undefined ? skipToken : () => fetchRunDiff(runId, item),
  });
}
