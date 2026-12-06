import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import type { AuditFacetsPayload, AuditSummaryPayload } from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { auditKeys } from '../lib/audit-keys';
import { filterQuery } from '../lib/audit-query';
import type { AuditSearch } from '../lib/audit-search';
import { fetchFacets, fetchSummary } from '../services/audit.service';

/** A reading of the header or of the selectors: its data, or why there is none. */
export interface AuditReading<T> {
  readonly data: T | null;
  readonly isLoading: boolean;
  readonly error: AppError | null;
  reload(): void;
}

export function readingOf<T>(query: {
  readonly data: T | undefined;
  readonly isPending: boolean;
  readonly error: AppError | null;
  refetch(): unknown;
}): AuditReading<T> {
  return {
    data: query.data ?? null,
    isLoading: query.isPending,
    error: query.error,
    reload: () => {
      void query.refetch();
    },
  };
}

/** The counts of the period of the search — the cards of the header (B-18). */
export function useAuditSummary(search: AuditSearch, now: Date): AuditReading<AuditSummaryPayload> {
  const key = useMemo(() => filterQuery(search, now).toString(), [search, now]);
  return readingOf(
    useQuery<AuditSummaryPayload, AppError>({
      queryKey: auditKeys.summary(key),
      queryFn: () => fetchSummary(new URLSearchParams(key)),
      refetchOnWindowFocus: false,
    }),
  );
}

/** What the selectors offer, in the period of the search (B-20). */
export function useAuditFacets(search: AuditSearch, now: Date): AuditReading<AuditFacetsPayload> {
  const key = useMemo(() => filterQuery(search, now).toString(), [search, now]);
  return readingOf(
    useQuery<AuditFacetsPayload, AppError>({
      queryKey: auditKeys.facets(key),
      queryFn: () => fetchFacets(new URLSearchParams(key)),
      refetchOnWindowFocus: false,
    }),
  );
}
