import { afterEach, describe, expect, it } from 'vitest';

import { logsSearchKey, readLogsSearch } from '@/features/diagnostics/lib/logs-search';
import {
  useDroppedFiltersStore,
  validateLogsSearch,
} from '@/features/diagnostics/store/dropped-filters.store';

/** Plan 18, S-05 — what a link to the logs said wrongly, past the router rewriting the address. */
describe('the filters a link dropped', () => {
  afterEach(() => {
    useDroppedFiltersStore.getState().clear();
  });

  it('remembers what the router dropped, and the view it was dropped from', () => {
    const raw = { level: 'verbose', traceId: 't1' };

    expect(validateLogsSearch(raw)).toEqual(readLogsSearch(raw));
    expect(useDroppedFiltersStore.getState().dropped).toEqual({
      keys: ['level'],
      view: logsSearchKey(readLogsSearch(raw)),
    });
  });

  it('is not erased by the rewritten address, validated again with nothing to drop', () => {
    validateLogsSearch({ level: 'verbose', traceId: 't1' });
    validateLogsSearch({ traceId: 't1' });

    expect(useDroppedFiltersStore.getState().dropped?.keys).toEqual(['level']);
  });

  it('remembers nothing for a link that said nothing wrong', () => {
    validateLogsSearch({ level: 'warn' });

    expect(useDroppedFiltersStore.getState().dropped).toBeNull();
  });

  it('takes the latest bad link over an earlier one, and forgets on clear', () => {
    validateLogsSearch({ level: 'verbose' });
    validateLogsSearch({ from: '2026-02-30' });

    expect(useDroppedFiltersStore.getState().dropped?.keys).toEqual(['from']);

    useDroppedFiltersStore.getState().clear();
    expect(useDroppedFiltersStore.getState().dropped).toBeNull();
  });
});
