import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useUsageExport } from '@/features/usage/hooks/useUsageExport';
import { USAGE_REFRESH_COALESCE_MS, useUsageRefresh } from '@/features/usage/hooks/useUsageRefresh';
import * as service from '@/features/usage/services/usage.service';
import { wsClient } from '@/shared/api/ws';
import * as download from '@/shared/lib/download';
import { providers } from '../../../../support/render';

const query = {
  from: '2026-09-01',
  to: '2026-09-30',
  timeZone: 'UTC',
  models: [],
  folder: undefined,
};

describe('the hooks of the usage screen — plan 16, B-14, B-20', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('exports one file at a time, and nothing without a period', async () => {
    let finish: (file: service.UsageExportFile) => void = () => undefined;
    const exporting = vi.spyOn(service, 'exportUsage').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
    const { result, rerender } = renderHook(({ asked }) => useUsageExport(asked), {
      wrapper: providers(),
      initialProps: { asked: query as typeof query | null },
    });

    act(() => {
      result.current.run('turn');
      result.current.run('day');
    });
    expect(exporting).toHaveBeenCalledTimes(1);
    expect(result.current.exporting).toBe('turn');

    await act(async () => {
      finish({ blob: new Blob(['x']), name: 'u.csv' });
      await Promise.resolve();
    });
    expect(result.current.saved).toBe('u.csv');
    act(() => {
      result.current.dismiss();
    });
    expect(result.current.saved).toBeNull();

    rerender({ asked: null });
    expect(result.current.available).toBe(false);
    act(() => {
      result.current.run('turn');
    });
    expect(exporting).toHaveBeenCalledTimes(1);
  });

  it('forgets a refresh still gathering when it goes, and ignores every frame but a completed turn — S-68', () => {
    vi.useFakeTimers();
    let listener: (frame: never) => void = () => undefined;
    const off = vi.fn();
    vi.spyOn(wsClient, 'onSessionFrame').mockImplementation((each) => {
      listener = each as never;
      return off;
    });
    const wrapper = providers();
    const { unmount } = renderHook(
      () => {
        useUsageRefresh();
      },
      { wrapper },
    );

    listener({ type: 'message.delta' } as never);
    listener({ type: 'turn.completed' } as never);
    listener({ type: 'turn.completed' } as never);
    unmount();
    vi.advanceTimersByTime(USAGE_REFRESH_COALESCE_MS * 2);

    expect(off).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
