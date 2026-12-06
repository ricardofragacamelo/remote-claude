import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { decisionKeys } from '../lib/decision-keys';
import { fetchDecision, markDecisionSeen } from '../services/decision.service';
import type { Decision } from '../types/decision';

/** One decision, by a deep link (B-15). */
export interface DecisionLink {
  readonly decision: Decision | undefined;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  reload(): void;
}

/**
 * The decision a link names, read from the server — answered, withdrawn or still open — and marked
 * seen once it is on screen open (D-11, S-80). Seen is said once per decision per mount, and a failure
 * to say it is only logged: it decides a reminder, never what the screen shows.
 */
export function useDecision(id: string): DecisionLink {
  const query = useQuery<Decision, AppError>({
    queryKey: decisionKeys.one(id),
    queryFn: () => fetchDecision(id),
  });
  const said = useRef<string | null>(null);
  const open = query.data?.status === 'open';

  useEffect(() => {
    if (open && said.current !== id) {
      said.current = id;
      markDecisionSeen(id).catch((error: unknown) => {
        logger.warn(
          { op: 'decision.seen', decisionId: id, err: error },
          'decision not marked seen',
        );
      });
    }
  }, [id, open]);

  return {
    decision: query.data,
    isLoading: query.isLoading,
    error: query.error,
    reload: () => {
      void query.refetch();
    },
  };
}
