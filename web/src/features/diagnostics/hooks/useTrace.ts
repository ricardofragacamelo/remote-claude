import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { logsKeys } from '../lib/logs-keys';
import { traceChain } from '../lib/log-trace';
import type { TraceChain } from '../lib/log-trace';
import { fetchLogTrace } from '../services/logs.service';
import type { LogTrace } from '../types/logs';

/** The chain of one trace, as the drawer shows it. */
export interface TraceQuery {
  readonly trace: LogTrace | undefined;
  readonly chain: TraceChain | undefined;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  reload(): void;
}

/**
 * Every line the buffer holds of one `traceId`, laid out by layer with its edges of I/O as bars
 * (plan 18, B-20, S-72) — nothing asked while no trace is open.
 */
export function useTrace(traceId: string | null): TraceQuery {
  const id = traceId ?? '';
  const query = useQuery<LogTrace, AppError>({
    queryKey: logsKeys.trace(id),
    queryFn: () => fetchLogTrace(id),
    enabled: traceId !== null,
  });

  return {
    trace: query.data,
    chain: query.data === undefined ? undefined : traceChain(query.data),
    isLoading: query.isPending && traceId !== null,
    error: query.error,
    reload: () => {
      void query.refetch();
    },
  };
}
