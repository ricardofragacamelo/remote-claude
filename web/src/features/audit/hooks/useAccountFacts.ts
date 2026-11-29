import { usePagedQuery } from '@/shared/hooks/usePagedQuery';
import type { PagedQuery } from '@/shared/hooks/usePagedQuery';
import type { AccountFactPage } from '../services/account-facts.service';

/** One section's facts, a page at a time, and the four states of the first page. */
export interface AccountFacts<F> extends Omit<PagedQuery<AccountFactPage<F>>, 'pages'> {
  readonly facts: readonly F[];
}

/**
 * A section of account facts — newest first, paged by cursor, held in the cache. Its failure is its
 * own: the rest of the trail carries on (S-197).
 */
export function useAccountFacts<F>(
  queryKey: readonly unknown[],
  fetchPage: (cursor: string | null) => Promise<AccountFactPage<F>>,
): AccountFacts<F> {
  const { pages, ...paging } = usePagedQuery({
    queryKey,
    fetchPage,
    nextCursor: (page) => page.nextCursor,
    refetchOnWindowFocus: true,
  });

  return { ...paging, facts: pages?.flatMap((page) => page.facts) ?? [] };
}
