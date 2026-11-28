import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { CAPABILITIES_POLL_MS, logsKeys } from '../lib/logs-keys';
import { fetchLogCapabilities } from '../services/logs.service';
import type { LogCapabilities } from '../types/logs';

/** What a screen knows about who reads the backend's log, and what there is to read. */
export interface LogCapabilitiesQuery {
  readonly capabilities: LogCapabilities | undefined;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  reload(): void;
}

/**
 * Whether the person operates this installation — and, for an operator, the backend's level and
 * what its buffer holds (plan 18, B-16). What the logs screen reads **before** asking for a line, to
 * explain itself to somebody who does not operate (S-64), and what the indicators of the status bar
 * read every minute, on whatever screen.
 *
 * @param enabled `false` before anybody is signed in — the navigation draws before the sign-in
 */
export function useLogCapabilities(enabled = true): LogCapabilitiesQuery {
  const query = useQuery<LogCapabilities, AppError>({
    queryKey: logsKeys.capabilities(),
    queryFn: fetchLogCapabilities,
    enabled,
    refetchInterval: CAPABILITIES_POLL_MS,
    refetchIntervalInBackground: false,
  });

  return {
    capabilities: query.data,
    isLoading: query.isPending && enabled,
    error: query.error,
    reload: () => {
      void query.refetch();
    },
  };
}
