import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { folderSessionKeys } from '@/features/session/hooks/useFolderSessions';
import { useSessionRun } from '@/features/session/hooks/useSessionRun';
import { api } from '@/shared/api/api';
import { conversationRef, OURS, WORKSPACE } from '../../../../support/history';
import { aQueryClient } from '../../../../support/workflow-unit';

afterEach(() => {
  vi.restoreAllMocks();
});

/** A live session of the folder, opened by [workflowRunId] or by a person. */
const aLive = (sessionId: string, workflowRunId?: unknown) => ({
  sessionId,
  conversation: conversationRef(OURS),
  workspacePath: WORKSPACE,
  status: 'running',
  ...(workflowRunId === undefined ? {} : { workflowRunId }),
});

/** The run that opened [sessionId], once the live sessions were read. */
async function runOf(sessionId: string, ...sessions: Record<string, unknown>[]) {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ sessions });
  const { client, wrapper } = aQueryClient();
  const { result, rerender } = renderHook(() => useSessionRun(WORKSPACE, sessionId), { wrapper });
  expect(result.current).toBeNull();
  await waitFor(() => {
    expect(client.getQueryData(folderSessionKeys.live(WORKSPACE))).toHaveLength(sessions.length);
  });
  expect(get).toHaveBeenCalledWith('/sessions?workspacePath=%2Fsrv%2Fprojects%2Fapp');
  // Drawn again with the answer in the cache, so what it says is what the answer says.
  rerender();
  return result;
}

describe('the run of a workflow that opened a session — S-206', () => {
  it('names the run that opened the session, read by the session id', async () => {
    const result = await runOf('s2', aLive('s1', 'run-other'), aLive('s2', 'run-7'));

    expect(result.current).toBe('run-7');
  });

  it.each([
    ['opened by a person', aLive('s1')],
    ['with an empty run', aLive('s1', '')],
    ['with a run that is not text', aLive('s1', 42)],
  ])('is null for a session %s', async (_case, session) => {
    const result = await runOf('s1', session, aLive('s2', 'run-7'));

    expect(result.current).toBeNull();
  });

  it('is null for a session the folder does not have live', async () => {
    const result = await runOf('gone', aLive('s1', 'run-7'));

    expect(result.current).toBeNull();
  });
});
