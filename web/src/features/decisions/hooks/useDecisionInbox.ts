import { useQuery } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { decisionKeys } from '../lib/decision-keys';
import { fetchOpenDecisions, fetchRecentDecisions } from '../services/decision.service';
import type { DecisionBox, RecentDecisions } from '../types/decision';
import { useDecisionFeed } from './useDecisionFeed';

/** What the box screen reads. */
export interface DecisionInbox {
  readonly box: DecisionBox | undefined;
  readonly recent: RecentDecisions | undefined;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  reload(): void;
}

/**
 * The box: what waits, live, and what was answered recently (B-12, B-13). Read again when the window
 * comes back to focus — the convergence the notification centre has (D-03).
 */
export function useDecisionInbox(): DecisionInbox {
  const open = useOpenBox();
  const recent = useQuery<RecentDecisions, AppError>({
    queryKey: decisionKeys.recent(),
    queryFn: () => fetchRecentDecisions(null),
    refetchOnWindowFocus: true,
  });

  return {
    box: open.data,
    recent: recent.data,
    isLoading: open.isLoading,
    error: open.error,
    reload: () => {
      void open.refetch();
      void recent.refetch();
    },
  };
}

/** How many decisions wait — the counter of the navigation (D-17); `0` while unknown. */
export function useDecisionCount(): number {
  return useOpenBox().data?.open ?? 0;
}

/** What waits, live, and read again on focus — one cache for the screen and the counter. */
function useOpenBox(): UseQueryResult<DecisionBox, AppError> {
  useDecisionFeed();

  return useQuery<DecisionBox, AppError>({
    queryKey: decisionKeys.open(),
    queryFn: fetchOpenDecisions,
    refetchOnWindowFocus: true,
  });
}
