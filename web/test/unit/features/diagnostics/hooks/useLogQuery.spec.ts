import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useLogQuery } from '@/features/diagnostics/hooks/useLogQuery';
import * as service from '@/features/diagnostics/services/logs.service';
import type { LogFilter, LogPage } from '@/features/diagnostics/types/logs';
import { aFailure, aPage, anEntry } from '../../../../support/logs';

/** A page that lands when the test says so. */
function deferred(): {
  promise: Promise<LogPage>;
  resolve(page: LogPage): void;
  reject(error: unknown): void;
} {
  let resolve: (page: LogPage) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<LogPage>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function keys(rows: readonly { key: string }[]): string[] {
  return rows.map((row) => row.key);
}

describe('useLogQuery — plan 18, B-16', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('drops the page of the old filter that lands after the filter changed — S-62', async () => {
    const old = deferred();
    const fresh = deferred();
    vi.spyOn(service, 'fetchLogPage')
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(fresh.promise);

    const { result, rerender } = renderHook(
      ({ filter, key }: { filter: LogFilter; key: string }) => useLogQuery(filter, key, true),
      { initialProps: { filter: { level: 'info' }, key: 'info' } },
    );

    rerender({ filter: { level: 'error' }, key: 'error' });
    await act(async () => {
      fresh.resolve(aPage([anEntry(9, { level: 'error' })]));
      await fresh.promise;
    });
    await act(async () => {
      old.resolve(aPage([anEntry(1), anEntry(2)]));
      await old.promise;
    });

    expect(result.current.view.key).toBe('error');
    expect(keys(result.current.view.rows)).toEqual(['e7.9']);
  });

  it('is loading under a new filter before its first answer, never the old rows', async () => {
    vi.spyOn(service, 'fetchLogPage')
      .mockResolvedValueOnce(aPage([anEntry(1)]))
      .mockReturnValueOnce(new Promise(() => undefined));
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useLogQuery({}, key, true),
      { initialProps: { key: 'a' } },
    );
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });

    rerender({ key: 'b' });

    expect(result.current.view).toMatchObject({ key: 'b', status: 'loading', rows: [] });
  });

  it('asks nothing while it may not', () => {
    const fetch = vi.spyOn(service, 'fetchLogPage');
    const { result } = renderHook(() => useLogQuery({}, 'a', false));

    expect(fetch).not.toHaveBeenCalled();
    expect(result.current.view.status).toBe('loading');
  });

  it('pages both ways from its cursors, one request per side at a time', async () => {
    const older = deferred();
    const fetch = vi
      .spyOn(service, 'fetchLogPage')
      .mockResolvedValueOnce(aPage([anEntry(5)], { prevCursor: 'e7.5', nextCursor: 'e7.5' }))
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(aPage([anEntry(6)], { nextCursor: null, lastCursor: 'e7.6' }));
    const { result } = renderHook(() => useLogQuery({ q: 'x' }, 'k', true));
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });

    act(() => {
      result.current.loadOlder();
      result.current.loadOlder();
    });
    expect(result.current.isLoadingOlder).toBe(true);
    await act(async () => {
      older.resolve(aPage([anEntry(4)], { prevCursor: null }));
      await older.promise;
    });
    await act(async () => {
      result.current.loadNewer();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(keys(result.current.view.rows)).toEqual(['e7.4', 'e7.5', 'e7.6']);
    });
    expect(fetch).toHaveBeenNthCalledWith(2, { q: 'x' }, { before: 'e7.5' });
    expect(fetch).toHaveBeenNthCalledWith(3, { q: 'x' }, { after: 'e7.5' });
    expect(fetch).toHaveBeenCalledTimes(3);

    act(() => {
      result.current.loadOlder();
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('asks newer lines after the last cursor at the end of the buffer', async () => {
    const fetch = vi
      .spyOn(service, 'fetchLogPage')
      .mockResolvedValueOnce(aPage([anEntry(5)], { nextCursor: null, lastCursor: 'e7.7' }))
      .mockResolvedValueOnce(aPage([]));
    const { result } = renderHook(() => useLogQuery({}, 'k', true));
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });

    await act(async () => {
      result.current.loadNewer();
      await Promise.resolve();
    });

    expect(fetch).toHaveBeenLastCalledWith({}, { after: 'e7.7' });
  });

  it('does not page from nowhere', async () => {
    const fetch = vi
      .spyOn(service, 'fetchLogPage')
      .mockResolvedValueOnce(aPage([], { lastCursor: null }));
    const { result } = renderHook(() => useLogQuery({}, 'k', true));
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });

    act(() => {
      result.current.loadOlder();
      result.current.loadNewer();
    });

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('says why the first page failed, and tries again on reload', async () => {
    const fetch = vi
      .spyOn(service, 'fetchLogPage')
      .mockRejectedValueOnce(aFailure('FORBIDDEN', 'diagnostics.error.operatorRequired'))
      .mockRejectedValueOnce(new Error('socket'))
      .mockResolvedValueOnce(aPage([anEntry(1)]));
    const { result } = renderHook(() => useLogQuery({}, 'k', true));

    await waitFor(() => {
      expect(result.current.view.error?.code).toBe('FORBIDDEN');
    });
    act(() => {
      result.current.reload();
    });
    await waitFor(() => {
      expect(result.current.view.error?.code).toBe('NETWORK_UNREACHABLE');
    });
    act(() => {
      result.current.reload();
    });
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('keeps the rows when "older" fails, and says why — only for the same view', async () => {
    vi.spyOn(service, 'fetchLogPage')
      .mockResolvedValueOnce(aPage([anEntry(5)], { prevCursor: 'e7.5' }))
      .mockRejectedValueOnce(aFailure('INVALID_INPUT', 'diagnostics.error.invalidCursor'));
    const { result } = renderHook(() => useLogQuery({}, 'k', true));
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });

    await act(async () => {
      result.current.loadOlder();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.moreError?.code).toBe('INVALID_INPUT');
    });
    expect(keys(result.current.view.rows)).toEqual(['e7.5']);
  });

  it('forgets the failure of "older" for a view that is gone', async () => {
    const older = deferred();
    vi.spyOn(service, 'fetchLogPage')
      .mockResolvedValueOnce(aPage([anEntry(5)], { prevCursor: 'e7.5' }))
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(new Promise(() => undefined));
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useLogQuery({}, key, true),
      { initialProps: { key: 'a' } },
    );
    await waitFor(() => {
      expect(result.current.view.status).toBe('ready');
    });

    act(() => {
      result.current.loadOlder();
    });
    rerender({ key: 'b' });
    await act(async () => {
      older.reject(aFailure('INVALID_INPUT', 'diagnostics.error.invalidCursor'));
      await older.promise.catch(() => undefined);
    });

    expect(result.current.moreError).toBeNull();
  });

  it('folds what the follow brings into the same view', async () => {
    vi.spyOn(service, 'fetchLogPage').mockResolvedValueOnce(aPage([anEntry(1)]));
    const { result } = renderHook(() => useLogQuery({}, 'k', true));
    await waitFor(() => {
      expect(result.current.generation).toBe(1);
    });

    act(() => {
      result.current.append({ entries: [anEntry(2)], lastCursor: 'e7.2', gap: 0 });
      result.current.reset('restarted');
    });

    expect(result.current.view.rows.map((row) => row.kind)).toEqual(['entry', 'entry', 'reset']);
  });
});
