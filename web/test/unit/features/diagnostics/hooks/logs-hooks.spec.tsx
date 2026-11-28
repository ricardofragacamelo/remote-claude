import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { useBackendLogLevel } from '@/features/diagnostics/hooks/useBackendLogLevel';
import { useBrowserDebug } from '@/features/diagnostics/hooks/useBrowserDebug';
import { useLogCapabilities } from '@/features/diagnostics/hooks/useLogCapabilities';
import { useLogExport } from '@/features/diagnostics/hooks/useLogExport';
import { useLogFacets } from '@/features/diagnostics/hooks/useLogFacets';
import { useTrace } from '@/features/diagnostics/hooks/useTrace';
import { logsKeys } from '@/features/diagnostics/lib/logs-keys';
import * as files from '@/features/diagnostics/lib/save-file';
import * as service from '@/features/diagnostics/services/logs.service';
import { useBrowserLevel } from '@/shared/logging/browser-level';
import { providers } from '../../../../support/render';
import {
  aFailure,
  aLevel,
  anEntry,
  operatorCapabilities,
  someFacets,
} from '../../../../support/logs';

function withClient(client: QueryClient) {
  return function Wrapper({ children }: { readonly children: ReactNode }): React.JSX.Element {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe('the hooks of the logs — plan 18', () => {
  afterEach(() => {
    act(() => {
      useBrowserLevel.getState().disable();
    });
    vi.restoreAllMocks();
  });

  it('reads the capabilities, and nothing before the sign-in', async () => {
    const fetch = vi
      .spyOn(service, 'fetchLogCapabilities')
      .mockResolvedValue(operatorCapabilities());
    const off = renderHook(() => useLogCapabilities(false), { wrapper: providers() });
    expect(off.result.current.isLoading).toBe(false);
    expect(fetch).not.toHaveBeenCalled();

    const { result } = renderHook(() => useLogCapabilities(), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.capabilities?.operator).toBe(true);
    });
    act(() => {
      result.current.reload();
    });
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });
  });

  it('asks the facets without the module and the operation', async () => {
    const fetch = vi.spyOn(service, 'fetchLogFacets').mockResolvedValue(someFacets());
    const { result } = renderHook(() => useLogFacets({ module: 'a', op: 'b', q: 'x' }, true), {
      wrapper: providers(),
    });

    await waitFor(() => {
      expect(result.current?.modules).toHaveLength(2);
    });
    expect(fetch).toHaveBeenCalledWith({ q: 'x' });
  });

  it('reads a trace only while one is open, and lays out its chain', async () => {
    const fetch = vi.spyOn(service, 'fetchLogTrace').mockResolvedValue({
      traceId: 't1',
      entries: [anEntry(1)],
      pairs: [],
    });
    const closed = renderHook(() => useTrace(null), { wrapper: providers() });
    expect(closed.result.current).toMatchObject({ isLoading: false, chain: undefined });

    const { result } = renderHook(() => useTrace('t1'), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.chain?.layers).toHaveLength(1);
    });
    act(() => {
      result.current.reload();
    });
    await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(2);
    });
  });

  it('changes the level, and every indicator reads the new state at once — S-74, S-134', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(logsKeys.capabilities(), operatorCapabilities());
    const raised = aLevel({
      current: 'debug',
      elevatedSince: '2026-11-28T12:00:00Z',
      changedBy: 'op',
    });
    vi.spyOn(service, 'changeLogLevel').mockResolvedValue(raised);
    vi.spyOn(service, 'revertLogLevel').mockResolvedValue(aLevel());
    const { result } = renderHook(() => useBackendLogLevel(), { wrapper: withClient(client) });

    act(() => {
      result.current.change('debug');
    });
    await waitFor(() => {
      expect(client.getQueryData(logsKeys.capabilities())).toMatchObject({ logLevel: raised });
    });
    act(() => {
      result.current.revert();
    });
    await waitFor(() => {
      expect(client.getQueryData(logsKeys.capabilities())).toMatchObject({ logLevel: aLevel() });
    });
  });

  it('leaves an empty cache empty, and says why a change was refused', async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    vi.spyOn(service, 'changeLogLevel').mockResolvedValueOnce(aLevel());
    vi.spyOn(service, 'revertLogLevel').mockRejectedValue(
      aFailure('SERVICE_UNAVAILABLE', 'diagnostics.error.trailUnavailable'),
    );
    const { result } = renderHook(() => useBackendLogLevel(), { wrapper: withClient(client) });

    act(() => {
      result.current.change('warn');
    });
    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });
    expect(client.getQueryData(logsKeys.capabilities())).toBeUndefined();

    act(() => {
      result.current.revert();
    });
    await waitFor(() => {
      expect(result.current.error?.code).toBe('SERVICE_UNAVAILABLE');
    });
  });

  it('exports one at a time, saves the file, and says why one was refused — S-79', async () => {
    const save = vi.spyOn(files, 'saveFile').mockImplementation(() => undefined);
    let finish: (file: service.LogExportFile) => void = () => undefined;
    vi.spyOn(service, 'exportLogs')
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockRejectedValueOnce(aFailure('SERVICE_UNAVAILABLE', 'diagnostics.error.trailUnavailable'));
    const { result } = renderHook(() => useLogExport({ level: 'warn' }));

    act(() => {
      result.current.run();
      result.current.run();
    });
    expect(result.current.isExporting).toBe(true);
    await act(async () => {
      finish({ blob: new Blob(['x']), name: 'backend-log-a-b.ndjson' });
      await Promise.resolve();
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(result.current.saved).toBe('backend-log-a-b.ndjson');

    await act(async () => {
      result.current.run();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.error?.code).toBe('SERVICE_UNAVAILABLE');
    });
    expect(result.current.saved).toBeNull();
  });

  it('switches debug in this browser on and off — S-75', () => {
    const { result } = renderHook(() => useBrowserDebug());

    act(() => {
      result.current.toggle();
    });
    expect(result.current.until).not.toBeNull();

    act(() => {
      result.current.toggle();
    });
    expect(result.current.until).toBeNull();
  });
});
