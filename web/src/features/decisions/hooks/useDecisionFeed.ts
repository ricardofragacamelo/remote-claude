import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';

import { followDecisions } from '../services/decision-follow.service';
import { applyChange, reloadBox } from './decision-cache';

/** The one follow of the box, shared by every screen that wants it live. */
let holders = 0;
let stop: (() => void) | null = null;

function retain(client: QueryClient): () => void {
  holders += 1;
  stop ??= followDecisions({
    onChange: (change, decision) => {
      applyChange(client, change, decision);
    },
    onStale: () => {
      reloadBox(client);
    },
  });

  return () => {
    holders -= 1;
    if (holders === 0) {
      stop?.();
      stop = null;
    }
  };
}

/**
 * Keeps the box live while the caller is up — the screen, the counter of the navigation — with
 * **one** follow however many hold it (B-12, D-03).
 */
export function useDecisionFeed(): void {
  const client = useQueryClient();

  useEffect(() => retain(client), [client]);
}
