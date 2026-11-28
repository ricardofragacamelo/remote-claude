import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';

import { useTraceDestination } from '@/shared/hooks/useTraceDestination';
import { useLogCapabilities } from './useLogCapabilities';

/**
 * Gives every error of the app its "see in the logs" (plan 18, B-20, S-73): while the person signed
 * in operates this installation, the shared error state's trace opens `/diagnostics/logs?traceId=…`.
 * Anybody else only copies it — and hands it to whoever operates.
 */
export function useLogsTraceLink(): void {
  const navigate = useNavigate();
  const operator = useLogCapabilities().capabilities?.operator === true;
  const offer = useTraceDestination((state) => state.offer);

  useEffect(() => {
    if (!operator) {
      return undefined;
    }

    return offer((traceId) => {
      void navigate({ to: '/diagnostics/logs', search: { traceId } });
    });
  }, [operator, offer, navigate]);
}
