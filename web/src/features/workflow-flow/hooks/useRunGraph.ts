import { useQuery } from '@tanstack/react-query';
import type { WorkflowRunFlowPayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { useDebouncedValue } from '@/shared/hooks/useDebouncedValue';
import { fetchRunGraph } from '../services/run-graph.service';

/**
 * How long a burst of changes of a run waits before its graph is read again (plan 36, S-117): one
 * request per window, however many steps moved in it.
 */
export const RUN_GRAPH_SETTLE_MS = 400;

/**
 * The keys of a run's drawing — under the workflows' own, so a reconnection that reads every run
 * again reads its drawing too (S-120).
 */
export const runGraphKeys = {
  all: (runId: string) => ['workflows', 'runs', 'graph', runId] as const,
  of: (runId: string, item: number | null, revision: string) =>
    ['workflows', 'runs', 'graph', runId, item, revision] as const,
};

/**
 * The drawing of a run (plan 36, B-23), read again when its record changes: [revision] says what
 * the screen holds of the run — the watch of plan 32 keeps it live —, and a change of it reads the
 * graph again once the burst settled (S-116, S-117). The drawing shown stays until the next one
 * comes; an answer to a revision already passed is never drawn, its key being another one.
 */
export function useRunGraph(runId: string, item: number | null, revision: string) {
  const settled = useDebouncedValue(revision, RUN_GRAPH_SETTLE_MS);
  return useQuery<WorkflowRunFlowPayload, AppError>({
    queryKey: runGraphKeys.of(runId, item, settled),
    queryFn: ({ signal }) => fetchRunGraph(runId, item, signal),
    // The drawing of the same run stays on the screen while the next is read — never another run's.
    placeholderData: (previous, query) => (query?.queryKey[3] === runId ? previous : undefined),
    gcTime: 0,
  });
}
