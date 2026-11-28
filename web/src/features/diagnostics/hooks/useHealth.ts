import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { usePageVisible } from '@/shared/hooks/usePageVisible';
import { HEALTH_REFRESH_MS, healthKeys, healthRetryDelay, isUnreachable } from '../lib/health-keys';
import { mergedItems, worstOf } from '../lib/health-view';
import { fetchHealth, runHealth } from '../services/health.service';
import type { HealthReport } from '../types/health';

/** What the health screen reads, and asks for. */
export interface Health {
  /** The last report that came — kept while the backend does not answer (S-111). */
  readonly report: HealthReport | undefined;
  readonly isLoading: boolean;

  /** The backend did not answer the last time; the screen tries again on its own, ever slower. */
  readonly unreachable: boolean;

  /** A refusal the backend did answer with — not the backend being away. */
  readonly error: AppError | null;

  /** A run in flight: `all`, the id of the one check, or `null`. */
  readonly running: string | null;

  /** Why the last "check again" did not run — `RATE_LIMITED` with the wait, most often. */
  readonly runError: AppError | null;
  checkAgain(): void;
  checkOne(id: string): void;
  reload(): void;
}

/** What a run of some checks makes of the report the screen holds. */
function withFresh(current: HealthReport | undefined, fresh: HealthReport): HealthReport {
  if (current === undefined) {
    return fresh;
  }

  const items = mergedItems(current.items, fresh.items);
  return { ...fresh, items, status: worstOf(items) };
}

/**
 * The health of the installation (plan 18, B-29): the report, checked again on its own every minute
 * **only while the page is visible** and at once when it comes back (S-114); "check again" for all,
 * or for one check (`POST /diagnostics/health/run`). A backend that does not answer keeps the last
 * good report on screen and is asked again with a growing wait (S-111).
 */
export function useHealth(): Health {
  const client = useQueryClient();
  const visible = usePageVisible();
  const wasVisible = useRef(visible);
  const [running, setRunning] = useState<string | null>(null);

  const query = useQuery<HealthReport, AppError>({
    queryKey: healthKeys.report(),
    queryFn: fetchHealth,
    refetchInterval: visible ? HEALTH_REFRESH_MS : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    gcTime: Number.POSITIVE_INFINITY,
    retry: (_count, error) => isUnreachable(error.code),
    retryDelay: (attempt) => healthRetryDelay(attempt + 1),
  });
  const { refetch } = query;

  useEffect(() => {
    if (visible && !wasVisible.current) {
      void refetch();
    }
    wasVisible.current = visible;
  }, [visible, refetch]);

  const mutation = useMutation<HealthReport, AppError, string | null>({
    mutationFn: (id) => runHealth(id === null ? undefined : [id]),
    onMutate: (id) => {
      setRunning(id ?? 'all');
    },
    onSuccess: (fresh, id) => {
      client.setQueryData<HealthReport>(healthKeys.report(), (current) =>
        id === null ? fresh : withFresh(current, fresh),
      );
    },
    onSettled: () => {
      setRunning(null);
    },
  });
  const { mutate } = mutation;

  const failure = query.error ?? query.failureReason;
  const unreachable = failure !== null && isUnreachable(failure.code);

  return {
    report: query.data,
    isLoading: query.data === undefined && !unreachable && query.error === null,
    unreachable,
    error: unreachable ? null : query.error,
    running,
    runError: mutation.error,
    checkAgain: useCallback(() => {
      mutate(null);
    }, [mutate]),
    checkOne: useCallback(
      (id: string) => {
        mutate(id);
      },
      [mutate],
    ),
    reload: useCallback(() => {
      void refetch();
    }, [refetch]),
  };
}
