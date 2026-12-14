import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import {
  BUILDER_POLL_MS,
  isAnswering,
  useBuilderConversation,
} from '@/features/workflow-editor/hooks/useBuilderConversation';
import { useBuilderSetup } from '@/features/workflow-editor/hooks/useBuilderSetup';
import {
  endBuilderConversation,
  fetchBuilderConversation,
  fetchBuilderModels,
  openBuilderConversation,
  sendBuilderTurn,
} from '@/features/workflow-editor/services/workflow-builder.service';
import { api } from '@/shared/api/api';
import { providers } from '../../../support/render';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function aConversation(
  more: Partial<WorkflowBuilderConversation> = {},
): WorkflowBuilderConversation {
  return {
    id: 'c 1',
    workflowId: 'wf-1',
    sessionId: 's1',
    workspace: '/srv/app',
    model: null,
    state: 'idle',
    round: 0,
    maxRounds: 3,
    endedReason: null,
    turns: [],
    ...more,
  };
}

describe('the routes of the assistant — plan 38, S-61', () => {
  it('calls the four routes with the id encoded in the path', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(aConversation());
    const get = vi.spyOn(api, 'get').mockResolvedValue(aConversation());
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);

    await openBuilderConversation({
      workflowId: 'wf-1',
      workspace: '/srv/app',
      model: null,
      locale: 'en',
    });
    await sendBuilderTurn('c 1', { prompt: 'p', yaml: '' });
    await fetchBuilderConversation('c 1');
    await endBuilderConversation('c 1');

    expect(post.mock.calls.map((call) => call[0])).toEqual([
      '/workflow-builder/conversations',
      '/workflow-builder/conversations/c%201/turns',
    ]);
    expect(get).toHaveBeenCalledWith('/workflow-builder/conversations/c%201');
    expect(remove).toHaveBeenCalledWith('/workflow-builder/conversations/c%201');
  });

  it('reads the models of the engine for the folder', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ models: [{ value: 'big' }] });

    await expect(fetchBuilderModels('stub', '/srv/app')).resolves.toEqual([{ value: 'big' }]);
    expect(get.mock.calls[0]?.[0]).toMatch(/^\/engines\/stub\/models\?folder=/);
  });
});

describe('the conversation of one editor — plan 38, B-12', () => {
  it('says which states are read again', () => {
    expect(isAnswering(null)).toBe(false);
    expect(isAnswering(aConversation({ state: 'thinking' }))).toBe(true);
    expect(isAnswering(aConversation({ state: 'fixing' }))).toBe(true);
    expect(isAnswering(aConversation({ state: 'ready' }))).toBe(false);
  });

  it('opens, sends with the text, reads each second while it thinks, and stops — S-62', async () => {
    // Idle until the request goes; then thinking once, and ready from then on.
    let reads: WorkflowBuilderConversation[] = [aConversation()];
    const get = vi
      .spyOn(api, 'get')
      .mockImplementation(
        () => Promise.resolve(reads.length > 1 ? reads.shift() : reads[0]) as never,
      );
    const post = vi
      .spyOn(api, 'post')
      .mockImplementation(
        (path: string) =>
          Promise.resolve(
            path.endsWith('/turns') ? aConversation({ state: 'thinking' }) : aConversation(),
          ) as never,
      );
    vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    const { result } = renderHook(() => useBuilderConversation('wf-1'), { wrapper: providers() });

    act(() => {
      result.current.start('/srv/app', 'big');
    });
    await waitFor(() => {
      expect(result.current.conversation?.state).toBe('idle');
    });
    expect(post.mock.calls[0]?.[1]).toEqual({
      workflowId: 'wf-1',
      workspace: '/srv/app',
      model: 'big',
      locale: 'en',
    });
    reads = [aConversation({ state: 'thinking' }), aConversation({ state: 'ready' })];
    act(() => {
      result.current.send('a notice', 'format: x');
    });
    await waitFor(() => {
      expect(result.current.conversation?.state).toBe('thinking');
    });
    expect(post.mock.calls[1]?.[1]).toEqual({ prompt: 'a notice', yaml: 'format: x' });
    await waitFor(
      () => {
        expect(result.current.conversation?.state).toBe('ready');
      },
      { timeout: BUILDER_POLL_MS * 4 },
    );
    const settled = get.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, BUILDER_POLL_MS * 1.5));
    expect(get.mock.calls.length).toBe(settled);
  });

  it('ends the conversation when the editor goes away, once — S-63', async () => {
    vi.spyOn(api, 'post').mockResolvedValue(aConversation());
    vi.spyOn(api, 'get').mockResolvedValue(aConversation());
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    const { result, unmount } = renderHook(() => useBuilderConversation('wf-1'), {
      wrapper: providers(),
    });

    act(() => {
      result.current.start('/srv/app', null);
    });
    await waitFor(() => {
      expect(result.current.conversation).not.toBeNull();
    });
    act(() => {
      result.current.end();
    });
    expect(result.current.conversation).toBeNull();
    unmount();

    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('ends a live conversation on unmount, and says a failed end only to the log', async () => {
    vi.spyOn(api, 'post').mockResolvedValue(aConversation());
    vi.spyOn(api, 'get').mockResolvedValue(aConversation());
    const remove = vi.spyOn(api, 'delete').mockRejectedValue(new Error('offline'));
    const { result, unmount } = renderHook(() => useBuilderConversation('wf-1'), {
      wrapper: providers(),
    });
    act(() => {
      result.current.start('/srv/app', null);
    });
    await waitFor(() => {
      expect(result.current.conversation).not.toBeNull();
    });
    unmount();

    expect(remove).toHaveBeenCalledWith('/workflow-builder/conversations/c%201');
  });

  it('hands over the refusal of opening — S-70', async () => {
    const refusal = Object.assign(new Error('x'), {
      code: 'ENGINE_CAPABILITY_UNAVAILABLE',
      messageKey: 'engine.error.capabilityUnavailable',
      params: {},
    });
    vi.spyOn(api, 'post').mockRejectedValue(refusal);
    const { result } = renderHook(() => useBuilderConversation('wf-1'), { wrapper: providers() });

    act(() => {
      result.current.start('/srv/app', null);
    });
    await waitFor(() => {
      expect(result.current.error).toBe(refusal);
    });
    expect(result.current.conversation).toBeNull();
  });
});

describe('what the panel asks before a conversation — plan 38, S-65', () => {
  it('remembers the folder per workflow, forgets the model on a new folder, and lists the models', async () => {
    vi.spyOn(api, 'get').mockImplementation(
      (path: string) =>
        Promise.resolve(
          path === '/engines'
            ? { defaultEngine: 'stub', engines: [] }
            : { models: [{ value: 'big', displayName: 'Big' }] },
        ) as never,
    );
    const first = renderHook(() => useBuilderSetup('wf-1'), { wrapper: providers() });
    expect(first.result.current.folder).toBeUndefined();

    act(() => {
      first.result.current.setModel('big');
      first.result.current.setFolder('/srv/app');
    });
    expect(first.result.current.model).toBeNull();
    await waitFor(() => {
      expect(first.result.current.models).toEqual([{ value: 'big', displayName: 'Big' }]);
    });
    act(() => {
      first.result.current.setFolder(undefined);
    });
    first.unmount();

    const again = renderHook(() => useBuilderSetup('wf-1'), { wrapper: providers() });
    expect(again.result.current.folder).toBe('/srv/app');
    const other = renderHook(() => useBuilderSetup('wf-2'), { wrapper: providers() });
    expect(other.result.current.folder).toBeUndefined();
  });
});

describe('the edges of the conversation — plan 38, B-12', () => {
  it('opens in the language of the screen, and sends or ends nothing before it opens', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(aConversation());
    vi.spyOn(api, 'get').mockResolvedValue(aConversation());
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    const { result } = renderHook(() => useBuilderConversation('wf-1'), {
      wrapper: providers('pt-BR'),
    });

    act(() => {
      result.current.send('p', '');
      result.current.end();
    });
    expect(post).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    act(() => {
      result.current.start('/srv/app', null);
    });
    await waitFor(() => {
      expect(post).toHaveBeenCalled();
    });
    expect(post.mock.calls[0]?.[1]).toMatchObject({ locale: 'pt-BR' });
  });

  it('reads a folder kept as something else as none', () => {
    localStorage.setItem('rc.visitor.workflowBuilder.folder.wf-9', JSON.stringify(7));
    const { result } = renderHook(() => useBuilderSetup('wf-9'), { wrapper: providers() });

    expect(result.current.folder).toBeUndefined();
    expect(result.current.models).toEqual([]);
  });
});
