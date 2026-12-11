import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { WorkflowRunPagePayload } from '@remote-claude/contracts';

import {
  useActiveRuns,
  useRunControls,
  useRunText,
  useStartRun,
  useWorkflowRun,
  useWorkflowRuns,
} from '@/features/workflow/hooks/useWorkflowRuns';
import { workflowKeys } from '@/features/workflow/lib/workflow-keys';
import { api } from '@/shared/api/api';
import {
  aQueryClient,
  aRun,
  aRunPage,
  aRunSummary,
  serveRunReads,
} from '../../../../support/workflow-unit';

afterEach(() => {
  vi.restoreAllMocks();
});

const PAGE = aRunPage(
  aRunSummary('done', { status: 'succeeded', startedAt: '2026-12-01T12:00:00.000Z' }),
  aRunSummary('live', { status: 'running', startedAt: '2026-12-01T09:00:00.000Z' }),
  aRunSummary('other', { workflowId: 'wf-2', status: 'running' }),
  aRunSummary('paused', { status: 'paused', startedAt: '2026-12-01T08:00:00.000Z' }),
);

/** The list answered with [PAGE], and a run with its own id. */
const serveRuns = () => serveRunReads(PAGE, (id) => aRun(id));

describe('the runs of the user — S-197', () => {
  it('lists every run, the active ones first, then the newest', async () => {
    const get = serveRuns();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRuns({}), { wrapper });

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => {
      expect(result.current.runs.map((run) => run.id)).toEqual(['other', 'live', 'paused', 'done']);
    });
    expect(result.current.error).toBeNull();
    expect(get).toHaveBeenCalledWith('/workflow-runs');
  });

  it('keeps only the runs of the filters — also one the watch put in the list', async () => {
    const get = serveRuns();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(
      () => useWorkflowRuns({ workflowId: 'wf-1', status: 'running' }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.runs.map((run) => run.id)).toEqual(['live']);
    });
    expect(get).toHaveBeenCalledWith('/workflow-runs?workflowId=wf-1&status=running');
  });

  it('says why the runs could not be read, and lists none', async () => {
    const refusal = new Error('NETWORK');
    vi.spyOn(api, 'get').mockRejectedValue(refusal);
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRuns({}), { wrapper });

    await waitFor(() => {
      expect(result.current.error).toBe(refusal);
    });
    expect(result.current.runs).toEqual([]);
  });

  it('counts only the runs in the engine hands — S-207', async () => {
    serveRuns();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useActiveRuns(), { wrapper });

    await waitFor(() => {
      expect(result.current.map((run) => run.id)).toEqual(['other', 'live', 'paused']);
    });
  });
});

describe('one run, and its text — S-186, S-202', () => {
  it('reads one run whole', async () => {
    serveRuns();
    const { wrapper } = aQueryClient();
    const { result } = renderHook(() => useWorkflowRun('r7'), { wrapper });

    await waitFor(() => {
      expect(result.current.data?.id).toBe('r7');
    });
  });

  it('reads the text only once the tab is open', async () => {
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue({
      status: 200,
      blob: new Blob(['format: remote-claude/run@1']),
      header: () => null,
    });
    const { wrapper } = aQueryClient();
    const { result, rerender } = renderHook(({ open }) => useRunText('r1', open), {
      wrapper,
      initialProps: { open: false },
    });

    await Promise.resolve();
    expect(bytes).not.toHaveBeenCalled();
    rerender({ open: true });
    await waitFor(() => {
      expect(result.current.data).toBe('format: remote-claude/run@1');
    });
    expect(bytes).toHaveBeenCalledWith('/workflow-runs/r1/text');
  });
});

describe('a run by hand — B-37', () => {
  it('starts a run with its inputs, then reads the lists again', async () => {
    serveRuns();
    const post = vi.spyOn(api, 'post').mockResolvedValue({ runId: 'r9', held: false });
    const { client, wrapper } = aQueryClient();
    client.setQueryData(workflowKeys.list(), { items: [] });
    const { result } = renderHook(() => useStartRun('wf-1'), { wrapper });

    await act(async () => {
      expect(await result.current.mutateAsync({ topic: 'x' })).toEqual({
        runId: 'r9',
        held: false,
      });
    });

    expect(post).toHaveBeenCalledWith('/workflows/wf-1/runs', { inputs: { topic: 'x' } });
    expect(client.getQueryState(workflowKeys.list())?.isInvalidated).toBe(true);
  });
});

describe('what can be done to a run — S-201, S-203', () => {
  /** The controls of r1, with r1 in the list and open. */
  function controlled() {
    serveRuns();
    const { client, wrapper } = aQueryClient();
    client.setQueryData(workflowKeys.runList({}), aRunPage(aRunSummary('r1')));
    client.setQueryData(workflowKeys.run('r1'), aRun('r1'));
    const { result } = renderHook(() => useRunControls('r1'), { wrapper });
    const statusOf = () =>
      client.getQueryData<WorkflowRunPagePayload>(workflowKeys.runList({}))?.items[0]?.status;
    return { client, result, statusOf };
  }

  it('applies a control, puts the run as it is now in the lists, and reads it again', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValue({ run: aRunSummary('r1', { status: 'paused' }), applied: true });
    const { client, result, statusOf } = controlled();

    await act(() => result.current.control.mutateAsync('pause'));

    expect(post).toHaveBeenCalledWith('/workflow-runs/r1/pause', {});
    expect(statusOf()).toBe('paused');
    expect(client.getQueryState(workflowKeys.run('r1'))?.isInvalidated).toBe(true);
  });

  it('applies a remediation and guidance the same way', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({ run: aRunSummary('r1', { status: 'running' }), applied: true })
      .mockResolvedValueOnce({ run: aRunSummary('r1', { status: 'waiting' }), applied: false });
    const { result, statusOf } = controlled();

    await act(() => result.current.remedy.mutateAsync({ error: 2, action: 'retry' }));
    expect(statusOf()).toBe('running');
    await act(() =>
      result.current.guide.mutateAsync({ text: 'look at the tests', target: 'current' }),
    );
    expect(statusOf()).toBe('waiting');

    expect(post.mock.calls.map(([path]) => path)).toEqual([
      '/workflow-runs/r1/remediations',
      '/workflow-runs/r1/guidance',
    ]);
  });

  it('changes nothing when the control is refused', async () => {
    const refusal = new Error('WORKFLOW_RUN_STATE_CONFLICT');
    vi.spyOn(api, 'post').mockRejectedValue(refusal);
    const { client, result, statusOf } = controlled();

    await act(async () => {
      await expect(result.current.control.mutateAsync('resume')).rejects.toBe(refusal);
    });

    expect(statusOf()).toBe('running');
    expect(client.getQueryState(workflowKeys.run('r1'))?.isInvalidated).toBe(false);
  });
});
