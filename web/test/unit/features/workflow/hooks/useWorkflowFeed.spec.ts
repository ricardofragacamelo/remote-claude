import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { WorkflowRunPagePayload } from '@remote-claude/contracts';

import { useWorkflowFeed } from '@/features/workflow/hooks/useWorkflowFeed';
import { useWorkflowRun, useWorkflowRuns } from '@/features/workflow/hooks/useWorkflowRuns';
import { workflowKeys } from '@/features/workflow/lib/workflow-keys';
import type { WorkflowWatchListener } from '@/features/workflow/services/workflow-watch.service';
import {
  aQueryClient,
  aRemediation,
  aRun,
  aRunPage,
  aRunSummary,
  aStep,
  serveRunReads,
} from '../../../../support/workflow-unit';

/** The watches the feed took, and how many it stopped — the socket is the watch service's spec. */
const watch = vi.hoisted(() => ({
  listeners: [] as WorkflowWatchListener[],
  stopped: 0,
}));

vi.mock('@/features/workflow/services/workflow-watch.service', () => ({
  watchWorkflows: (listener: WorkflowWatchListener) => {
    watch.listeners.push(listener);
    return () => {
      watch.stopped += 1;
    };
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  watch.listeners.length = 0;
  watch.stopped = 0;
});

/** The listener of the one watch up now. */
function feed(): WorkflowWatchListener {
  const listener = watch.listeners.at(-1);
  if (listener === undefined) {
    throw new Error('no watch was taken');
  }
  return listener;
}

/** The REST answers of r1 and of the list of runs, counted. */
const serveRuns = () =>
  serveRunReads(aRunPage(aRunSummary('r1')), (id) => aRun(id, { steps: [aStep(1)] }));

const runReads = (get: ReturnType<typeof serveRuns>) =>
  get.mock.calls.filter(([path]) => path === '/workflow-runs/r1').length;

describe('one watch for every screen that wants the runs live — B-35', () => {
  it('takes one watch however many hold it, and stops it when the last lets go', () => {
    const { wrapper } = aQueryClient();
    const first = renderHook(() => useWorkflowFeed(), { wrapper });
    const second = renderHook(() => useWorkflowFeed(), { wrapper });
    expect(watch.listeners).toHaveLength(1);

    first.unmount();
    expect(watch.stopped).toBe(0);
    second.unmount();
    expect(watch.stopped).toBe(1);

    renderHook(() => useWorkflowFeed(), { wrapper }).unmount();
    expect(watch.listeners).toHaveLength(2);
    expect(watch.stopped).toBe(2);
  });

  it('reads the list of workflows again when one of them changed', () => {
    const { client, wrapper } = aQueryClient();
    client.setQueryData(workflowKeys.list(), { items: [] });
    client.setQueryData(workflowKeys.run('r9'), aRun('r9'));
    client.setQueryData([...workflowKeys.detail('wf-1'), 'editor'], { id: 'wf-1' });
    client.setQueryData([...workflowKeys.detail('wf-2'), 'editor'], { id: 'wf-2' });
    renderHook(() => useWorkflowFeed(), { wrapper });

    act(() => {
      feed().onDefinition(null);
    });
    expect(client.getQueryState(workflowKeys.list())?.isInvalidated).toBe(true);
    expect(client.getQueryState([...workflowKeys.detail('wf-1'), 'editor'])?.isInvalidated).toBe(
      false,
    );

    act(() => {
      feed().onDefinition('wf-1');
    });
    // An editor open on it reads it again — the version saved elsewhere (plan 36, S-89).
    expect(client.getQueryState([...workflowKeys.detail('wf-1'), 'editor'])?.isInvalidated).toBe(
      true,
    );
    expect(client.getQueryState([...workflowKeys.detail('wf-2'), 'editor'])?.isInvalidated).toBe(
      false,
    );
    expect(client.getQueryState(workflowKeys.run('r9'))?.isInvalidated).toBe(false);
  });
});

describe('the open run, live — S-185, S-186, S-187', () => {
  it('applies a step of the open run without reading it again — S-186', async () => {
    const get = serveRuns();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRun('r1'), { wrapper });
    await waitFor(() => {
      expect(result.current.data?.steps).toHaveLength(1);
    });

    act(() => {
      feed().onStep('r1', aStep(2, { status: 'waiting' }));
      feed().onStep('r1', aStep(1, { status: 'succeeded' }));
    });

    await waitFor(() => {
      expect(result.current.data?.steps).toEqual([
        aStep(1, { status: 'succeeded' }),
        aStep(2, { status: 'waiting' }),
      ]);
    });
    expect(runReads(get)).toBe(1);
  });

  it('a step, a head and a remediation of another run leave the open one alone — S-187', async () => {
    serveRuns();
    const { client, wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRun('r1'), { wrapper });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });
    const before = result.current.data;

    act(() => {
      feed().onStep('r2', aStep(5));
      feed().onRun(aRunSummary('r2', { status: 'failed' }));
      feed().onRemediation('r2', aRemediation());
    });

    expect(client.getQueryData(workflowKeys.run('r1'))).toBe(before);
    expect(client.getQueryData(workflowKeys.run('r2'))).toBeUndefined();
  });

  it('applies the head and a remediation of the open run in place', async () => {
    const get = serveRuns();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRun('r1'), { wrapper });
    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });

    act(() => {
      feed().onRun(aRunSummary('r1', { status: 'paused', sessions: 4 }));
      feed().onRemediation('r1', aRemediation({ action: 'pause' }));
    });

    await waitFor(() => {
      expect(result.current.data).toMatchObject({
        status: 'paused',
        sessions: 4,
        remediations: [{ action: 'pause' }],
        steps: [aStep(1)],
      });
    });
    expect(runReads(get)).toBe(1);
  });

  it('reads the open run and the lists again over REST when the watch went stale — S-186', async () => {
    const get = serveRuns();
    const { wrapper } = aQueryClient();
    const run = renderHook(() => useWorkflowRun('r1'), { wrapper });
    const runs = renderHook(() => useWorkflowRuns({}), { wrapper });
    await waitFor(() => {
      expect(run.result.current.data).toBeDefined();
      expect(runs.result.current.runs).toHaveLength(1);
    });
    expect(watch.listeners).toHaveLength(1);

    act(() => {
      feed().onStale();
    });

    await waitFor(() => {
      expect(runReads(get)).toBe(2);
    });
    expect(get.mock.calls.filter(([path]) => path === '/workflow-runs')).toHaveLength(2);
  });

  it('a new run appears in the list live, without reading it again — S-198', async () => {
    const get = serveRuns();
    const { client, wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRuns({}), { wrapper });
    await waitFor(() => {
      expect(result.current.runs).toHaveLength(1);
    });

    act(() => {
      feed().onRun(aRunSummary('r2', { startedAt: '2026-12-02T10:00:00.000Z' }));
    });

    await waitFor(() => {
      expect(result.current.runs.map((run) => run.id)).toEqual(['r2', 'r1']);
    });
    expect(
      client.getQueryData<WorkflowRunPagePayload>(workflowKeys.runList({}))?.items,
    ).toHaveLength(2);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
