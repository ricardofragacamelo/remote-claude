import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { runGraphKeys, useRunGraph } from '@/features/workflow-flow';
import { fetchRunGraph } from '@/features/workflow-flow/services/run-graph.service';
import { api } from '@/shared/api/api';
import { providers } from '../../../support/render';
import { aRunFlow } from '../../../support/workflow-graph';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('reading the drawing of a run — plan 36, B-23', () => {
  it('asks for the batch when one is chosen, and for the current one otherwise', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(aRunFlow());
    const signal = new AbortController().signal;
    await fetchRunGraph('run/1', null, signal);
    await fetchRunGraph('run-1', 2, signal);
    expect(get.mock.calls.map(([path]) => path)).toEqual([
      '/workflow-runs/run%2F1/graph',
      '/workflow-runs/run-1/graph?item=2',
    ]);
    expect(runGraphKeys.all('run-1')).toEqual(['workflows', 'runs', 'graph', 'run-1']);
  });

  it('keeps the drawing of the same run while the next is read, never one of another run', async () => {
    let answer = aRunFlow();
    vi.spyOn(api, 'get').mockImplementation(() => Promise.resolve(answer));
    const { result, rerender } = renderHook(
      ({ runId, revision }) => useRunGraph(runId, null, revision),
      { wrapper: providers(), initialProps: { runId: 'run-1', revision: 'a' } },
    );
    await waitFor(() => {
      expect(result.current.data?.current).toBe('tell');
    });

    answer = aRunFlow({ current: null });
    rerender({ runId: 'run-1', revision: 'b' });
    expect(result.current.data?.current).toBe('tell');
    await waitFor(() => {
      expect(result.current.data?.current).toBeNull();
    });

    answer = aRunFlow({ runId: 'run-2' });
    rerender({ runId: 'run-2', revision: 'b' });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => {
      expect(result.current.data?.runId).toBe('run-2');
    });
  });
});
