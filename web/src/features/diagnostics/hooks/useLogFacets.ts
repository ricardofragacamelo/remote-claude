import { useQuery } from '@tanstack/react-query';

import { facetFilter } from '../lib/log-filter';
import { logsKeys } from '../lib/logs-keys';
import { fetchLogFacets } from '../services/logs.service';
import type { LogFacets, LogFilter } from '../types/logs';

/**
 * The modules and operations the selectors offer, with how many lines carry each (plan 18, B-18,
 * S-65) — so nobody types a technical name. Asked with the rest of the view's filter but **not** the
 * module and the operation themselves: a selector that only offered what is already chosen would
 * offer nothing else.
 */
export function useLogFacets(filter: LogFilter, enabled: boolean): LogFacets | undefined {
  const rest = facetFilter(filter);
  const query = useQuery({
    queryKey: logsKeys.facets(JSON.stringify(rest)),
    queryFn: () => fetchLogFacets(rest),
    enabled,
  });

  return query.data;
}
