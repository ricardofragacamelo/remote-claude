import { create } from 'zustand';

import { droppedLogsSearch, logsSearchKey, readLogsSearch } from '../lib/logs-search';
import type { LogsSearchKey } from '../lib/logs-search';

export interface DroppedFiltersState {
  /** The filters the address carried and the router dropped, and the view they were dropped from. */
  readonly dropped: { readonly keys: readonly LogsSearchKey[]; readonly view: string } | null;

  /** Looks at an address as the router reads it, and remembers what it had to drop — if anything. */
  noticed(search: Readonly<Record<string, unknown>>): void;

  /** Forgets it: the screen that said it is gone. */
  clear(): void;
}

/**
 * What a link to the logs said wrongly, remembered past the moment the router reads it (plan 18,
 * S-05).
 *
 * The router validates the search and then **rewrites the address** with what it kept, so by the
 * time the screen renders, the address no longer carries what was dropped — and the warning has
 * nothing to read. The router's own validation is the one moment that sees it; it hands it here.
 * Only a drop is remembered: the rewritten address, validated again, drops nothing and must not
 * erase the warning it caused.
 */
export const useDroppedFiltersStore = create<DroppedFiltersState>((set) => ({
  dropped: null,
  noticed: (search) => {
    const keys = droppedLogsSearch(search);

    if (keys.length > 0) {
      set({ dropped: { keys, view: logsSearchKey(readLogsSearch(search)) } });
    }
  },
  clear: () => {
    set({ dropped: null });
  },
}));

/**
 * The router's `validateSearch` for the logs: reads the search, and tells the store what it had to
 * drop. The one place the two meet, so the route table stays a table.
 */
export function validateLogsSearch(
  search: Readonly<Record<string, unknown>>,
): ReturnType<typeof readLogsSearch> {
  useDroppedFiltersStore.getState().noticed(search);

  return readLogsSearch(search);
}
