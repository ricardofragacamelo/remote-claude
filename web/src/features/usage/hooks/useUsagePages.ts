import { usePagedQuery } from '@/shared/hooks/usePagedQuery';
import type { PagedQuery } from '@/shared/hooks/usePagedQuery';
import { usageKeys } from '../lib/usage-keys';
import { fetchUsageBreakdown, fetchUsageDetail } from '../services/usage.service';
import type { BreakdownRequest } from '../services/usage.service';
import type { UsageBreakdownPage, UsageDetail, UsageQuery, UsageSubject } from '../types/usage';
import { USAGE_STALE_MS } from './usage-read';

/**
 * The rows of a breakdown (B-17), a page at a time by the cursor the backend hands out — a new order,
 * search or filter is another key, and starts again from the first page.
 */
export function useUsageBreakdown(
  query: UsageQuery,
  request: BreakdownRequest,
): PagedQuery<UsageBreakdownPage> {
  return usePagedQuery({
    queryKey: usageKeys.breakdown(query, request.dimension, {
      q: request.q,
      sort: request.sort,
      order: request.order,
    }),
    fetchPage: (cursor) => fetchUsageBreakdown(query, request, cursor),
    nextCursor: (page) => page.nextCursor,
    refetchOnWindowFocus: true,
    staleTimeMs: USAGE_STALE_MS,
  });
}

/** The turns of a session or a conversation (B-19), newest first, a page at a time. */
export function useUsageDetail(subject: UsageSubject): PagedQuery<UsageDetail> {
  return usePagedQuery({
    queryKey: usageKeys.detail(subject),
    fetchPage: (cursor) => fetchUsageDetail(subject, cursor),
    nextCursor: (page) => page.nextCursor,
    refetchOnWindowFocus: false,
    staleTimeMs: USAGE_STALE_MS,
  });
}
