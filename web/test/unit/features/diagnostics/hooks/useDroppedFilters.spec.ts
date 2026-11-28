import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';

import { useDroppedFilters } from '@/features/diagnostics/hooks/useDroppedFilters';
import { readLogsSearch } from '@/features/diagnostics/lib/logs-search';
import {
  useDroppedFiltersStore,
  validateLogsSearch,
} from '@/features/diagnostics/store/dropped-filters.store';

/** Plan 18, S-05 — the warning belongs to the view the bad link opened, and to the screen. */
describe('useDroppedFilters', () => {
  afterEach(() => {
    useDroppedFiltersStore.getState().clear();
  });

  it('answers what the link of this view dropped', () => {
    validateLogsSearch({ level: 'verbose', traceId: 't1' });

    const { result } = renderHook(() => useDroppedFilters(readLogsSearch({ traceId: 't1' })));

    expect(result.current).toEqual(['level']);
  });

  it('answers nothing once the view is another one', () => {
    validateLogsSearch({ level: 'verbose', traceId: 't1' });

    const { result } = renderHook(() => useDroppedFilters(readLogsSearch({ traceId: 't2' })));

    expect(result.current).toEqual([]);
  });

  it('answers nothing when nothing was dropped', () => {
    const { result } = renderHook(() => useDroppedFilters(readLogsSearch({})));

    expect(result.current).toEqual([]);
  });

  it('forgets the warning when the screen goes', () => {
    validateLogsSearch({ level: 'verbose' });
    const { unmount } = renderHook(() => useDroppedFilters(readLogsSearch({})));

    unmount();

    expect(useDroppedFiltersStore.getState().dropped).toBeNull();
  });
});
