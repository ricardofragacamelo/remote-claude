import { useEffect } from 'react';

import { logsSearchKey } from '../lib/logs-search';
import type { LogsSearch, LogsSearchKey } from '../lib/logs-search';
import { useDroppedFiltersStore } from '../store/dropped-filters.store';

/**
 * The filters the link of this view carried and the router dropped — empty once the view is another
 * one (the person changed a filter), and forgotten when the screen goes (plan 18, S-05).
 */
export function useDroppedFilters(search: LogsSearch): readonly LogsSearchKey[] {
  const dropped = useDroppedFiltersStore((state) => state.dropped);
  const clear = useDroppedFiltersStore((state) => state.clear);

  useEffect(() => clear, [clear]);

  return dropped !== null && dropped.view === logsSearchKey(search) ? dropped.keys : [];
}
