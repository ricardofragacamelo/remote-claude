import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { usageKeys } from '../lib/usage-keys';

/** How long a read of the screen stays good — a `turn.completed` takes it down sooner (S-67). */
export const USAGE_STALE_MS = 30_000;

/** Where one read of the usage screen stands: its answer, loading, failed, and how to try again. */
export interface UsageRead<T> {
  readonly data: T | undefined;

  /** Asking, with nothing to show yet — never for a read that is not asked at all. */
  readonly isLoading: boolean;
  readonly error: AppError | null;
  retry(): void;
}

/**
 * One read of the usage screen, held in the query cache (B-14): thirty seconds good, never retried
 * on its own — a period too long is still too long the second time, and "try again" is a button —
 * and the last answer kept on screen while a new filter is asked.
 *
 * @param fetch `null` while the read cannot be asked yet — the zone unknown, the period invalid
 */
export function useUsageRead<T>(
  queryKey: readonly unknown[],
  fetch: (() => Promise<T>) | null,
): UsageRead<T> {
  const query = useQuery<T, AppError>({
    queryKey,
    queryFn: fetch ?? skipToken,
    staleTime: USAGE_STALE_MS,
    retry: false,
    // A new filter keeps the last answer on screen while the next one comes: the chart does not
    // flash back to its skeleton on every click.
    placeholderData: keepPreviousData,
  });

  const { data, error, isLoading, refetch } = query;
  const retry = (): void => {
    void refetch();
  };

  return { data, isLoading, error, retry };
}

/**
 * Takes down every read of the screen — the reads on screen ask again, the others the next time they
 * show (S-67). The settings are the user's, not the turns': neither a turn nor a new zone changes
 * them behind the answer already in the cache.
 */
export function invalidateUsageReads(client: QueryClient): Promise<void> {
  return client.invalidateQueries({
    queryKey: usageKeys.all,
    predicate: (query) => query.queryKey[1] !== 'settings',
  });
}
