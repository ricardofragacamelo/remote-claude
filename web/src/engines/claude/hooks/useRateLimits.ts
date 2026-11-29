import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { readStateOf, type ReadState } from '@/features/agent-settings';
import { fetchRateLimits } from '../services/claude-engine.service';
import type { RateLimitsView, RateLimitWindow } from '../types/rate-limits';
import { claudeEngineKeys } from './claude-engine-keys';

/** How often the screen reads the windows again while it is open — never real-time (D-09), just kept fresh. */
export const RATE_LIMITS_POLL_MS = 60_000;

/** The rate-limit windows of the account, and the four states of reading them. */
export interface RateLimits extends ReadState {
  readonly windows: readonly RateLimitWindow[];

  /**
   * Whether the account has plan limits at all — `false` for a key of the API, Bedrock or Vertex,
   * which is neither an error nor "no reading yet" (plan 16, S-58, S-80); `null` until it is read.
   */
  readonly applicable: boolean | null;
}

export function useRateLimits(): RateLimits {
  const query = useQuery<RateLimitsView, AppError>({
    queryKey: claudeEngineKeys.rateLimits(),
    queryFn: () => fetchRateLimits(),
    retry: false,
    refetchInterval: RATE_LIMITS_POLL_MS,
  });

  return {
    windows: query.data?.windows ?? [],
    applicable: query.data?.applicable ?? null,
    ...readStateOf(query),
  };
}
