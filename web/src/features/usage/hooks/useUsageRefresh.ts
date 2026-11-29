import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { wsClient } from '@/shared/api/ws';
import { logger } from '@/shared/logging/logger';
import { invalidateUsageReads } from './usage-read';

/**
 * How long the burst of `turn.completed` is gathered before the reads of the screen go again — a
 * few sessions ending together are one refresh, never one per event (S-68).
 */
export const USAGE_REFRESH_COALESCE_MS = 750;

/**
 * Keeps the usage screen true while it is open, without a reload (plan 16, B-14, S-67): every
 * `turn.completed` observed on any session this web follows takes `usageKeys.all` down — the reads
 * on screen ask again, the others are asked again the next time they are shown. The events of a
 * burst are gathered into one (S-68).
 *
 * Mounted once by the shell, for somebody signed in: a turn that ends while another screen is on is
 * still a turn the usage screen has to count when it comes back.
 */
export function useUsageRefresh(): void {
  const client = useQueryClient();

  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | null = null;

    const off = wsClient.onSessionFrame((frame) => {
      if (frame.type !== 'turn.completed' || pending !== null) {
        return;
      }

      pending = setTimeout(() => {
        pending = null;
        logger.debug({ op: 'usage.refresh' }, 'usage reads invalidated by a completed turn');
        void invalidateUsageReads(client);
      }, USAGE_REFRESH_COALESCE_MS);
    });

    return () => {
      off();
      if (pending !== null) {
        clearTimeout(pending);
      }
    };
  }, [client]);
}
