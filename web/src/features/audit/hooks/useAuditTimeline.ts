import { useMemo } from 'react';

import type { AuditTimelinePagePayload } from '@remote-claude/contracts';

import { usePagedQuery } from '@/shared/hooks/usePagedQuery';
import type { PagedQuery } from '@/shared/hooks/usePagedQuery';
import { auditKeys } from '../lib/audit-keys';
import { timelineQuery } from '../lib/audit-query';
import type { AuditSearch } from '../lib/audit-search';
import { itemsOf } from '../lib/timeline';
import type { TimelineItem } from '../lib/timeline';
import { fetchTimeline } from '../services/audit.service';

/** The list of the trail, as the screen reads it. */
export interface AuditTimeline extends Omit<PagedQuery<AuditTimelinePagePayload>, 'pages'> {
  readonly items: readonly TimelineItem[];
  /** The head of the trail the first page was read at — what the live trail follows from. */
  readonly head: string | null;
}

/**
 * The timeline of a search, page after page (plan 14, B-17). The key is the query the search asks
 * for, so a filter applied twice is the same list from the cache, and a new filter starts from the
 * top — the answer still arriving for the filter before it is dropped (S-78).
 *
 * @param now the instant a preset's period is computed at — the moment the search was applied
 */
export function useAuditTimeline(search: AuditSearch, now: Date): AuditTimeline {
  const query = useMemo(() => timelineQuery(search, now), [search, now]);
  const key = query.toString();
  const paged = usePagedQuery<AuditTimelinePagePayload>({
    queryKey: auditKeys.timeline(key),
    fetchPage: (cursor) => fetchTimeline(new URLSearchParams(key), cursor),
    nextCursor: (page) => page.nextCursor,
    refetchOnWindowFocus: false,
  });
  const items = useMemo(() => (paged.pages ?? []).flatMap(itemsOf), [paged.pages]);

  return { ...paged, items, head: paged.pages?.[0]?.head ?? null };
}
