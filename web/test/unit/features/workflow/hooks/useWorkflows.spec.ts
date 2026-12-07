import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import {
  useWorkflowDetail,
  useWorkflows,
  useWorkflowVersion,
} from '@/features/workflow/hooks/useWorkflows';
import { api } from '@/shared/api/api';
import { aQueryClient } from '../../../../support/workflow-unit';

afterEach(() => {
  vi.restoreAllMocks();
});

const LIST = { items: [{ id: 'w1', name: 'Review' }], paused: false };

/** `GET /workflows` answered with [LIST], counted. */
function serveList() {
  return vi.spyOn(api, 'get').mockResolvedValue(LIST);
}

const listReads = (get: ReturnType<typeof serveList>) =>
  get.mock.calls.filter(([path]) => path === '/workflows').length;

/** The hook mounted on a cache of its own, once the list was read. */
async function mounted() {
  const { wrapper } = aQueryClient();
  const hook = renderHook(() => useWorkflows(), { wrapper });
  await waitFor(() => {
    expect(hook.result.current.list).toEqual(LIST);
  });
  return hook;
}

describe('the workflows of the user — S-185', () => {
  it('lists them, loading first', async () => {
    serveList();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflows(), { wrapper });

    expect(result.current).toMatchObject({ isLoading: true, list: undefined, error: null });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.list).toEqual(LIST);
  });

  it('says why the list could not be read', async () => {
    const refusal = new Error('NETWORK');
    vi.spyOn(api, 'get').mockRejectedValue(refusal);
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflows(), { wrapper });

    await waitFor(() => {
      expect(result.current.error).toBe(refusal);
    });
    expect(result.current.list).toBeUndefined();
  });

  it('activates by version and hash, then reads the list again', async () => {
    const get = serveList();
    const post = vi.spyOn(api, 'post').mockResolvedValue({});
    const { result } = await mounted();

    await act(() =>
      result.current.activate.mutateAsync({ id: 'w1', version: 2, contentHash: 'sha256:x' }),
    );

    expect(post).toHaveBeenCalledWith('/workflows/w1/activation', {
      version: 2,
      contentHash: 'sha256:x',
    });
    await waitFor(() => {
      expect(listReads(get)).toBe(2);
    });
  });

  it('deactivates, then reads the list again', async () => {
    const get = serveList();
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    const { result } = await mounted();

    await act(() => result.current.deactivate.mutateAsync('w1'));

    expect(remove).toHaveBeenCalledWith('/workflows/w1/activation');
    await waitFor(() => {
      expect(listReads(get)).toBe(2);
    });
  });

  it('flips the global switch, then reads the list again', async () => {
    const get = serveList();
    const put = vi.spyOn(api, 'put').mockResolvedValue({ paused: true, pausedRuns: 2 });
    const { result } = await mounted();

    await act(() => result.current.pause.mutateAsync(true));

    expect(put).toHaveBeenCalledWith('/workflows/pause', { paused: true });
    await waitFor(() => {
      expect(listReads(get)).toBe(2);
    });
  });

  it('keeps the list as it was when a change is refused', async () => {
    const get = serveList();
    const refusal = new Error('WORKFLOW_INVALID');
    vi.spyOn(api, 'post').mockRejectedValue(refusal);
    const { result } = await mounted();

    await act(async () => {
      await expect(
        result.current.activate.mutateAsync({ id: 'w1', version: 1, contentHash: 'h' }),
      ).rejects.toBe(refusal);
    });

    await waitFor(() => {
      expect(result.current.activate.error).toBe(refusal);
    });
    expect(listReads(get)).toBe(1);
  });
});

describe('one workflow and one of its versions — S-189', () => {
  it('reads nothing while no workflow is chosen', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({});
    const { wrapper } = aQueryClient();
    const detail = renderHook(() => useWorkflowDetail(null), { wrapper });
    const noId = renderHook(() => useWorkflowVersion(null, 1), { wrapper });
    const noVersion = renderHook(() => useWorkflowVersion('w1', null), { wrapper });

    expect(detail.result.current.fetchStatus).toBe('idle');
    expect(noId.result.current.fetchStatus).toBe('idle');
    expect(noVersion.result.current.fetchStatus).toBe('idle');
    await Promise.resolve();
    expect(get).not.toHaveBeenCalled();
  });

  it('reads a workflow and a version once both are known', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockImplementation((path: string) => Promise.resolve({ path }) as never);
    const { wrapper } = aQueryClient();
    const detail = renderHook(() => useWorkflowDetail('w1'), { wrapper });
    const version = renderHook(() => useWorkflowVersion('w1', 2), { wrapper });

    await waitFor(() => {
      expect(detail.result.current.data).toEqual({ path: '/workflows/w1' });
      expect(version.result.current.data).toEqual({ path: '/workflows/w1/versions/2' });
    });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('a refetch forced without an id asks for the empty one, never another workflow', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({});
    const { wrapper } = aQueryClient();
    const detail = renderHook(() => useWorkflowDetail(null), { wrapper });
    const version = renderHook(() => useWorkflowVersion(null, null), { wrapper });

    await act(async () => {
      await detail.result.current.refetch();
      await version.result.current.refetch();
    });

    expect(get.mock.calls.map(([path]) => path)).toEqual(['/workflows/', '/workflows//versions/0']);
  });
});
