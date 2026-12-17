import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useBuilderConversation } from '@/features/workflow-editor/hooks/useBuilderConversation';
import { NO_AGENT } from '@/features/workflow-editor/lib/workflow-agent';
import { useProposal } from '@/features/workflow-editor/hooks/useProposal';
import { useStepFocus } from '@/features/workflow-editor/hooks/useStepFocus';
import type { BuilderWatchListener } from '@/features/workflow-editor/services/workflow-builder.service';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { providers } from '../../../support/render';
import {
  aBuilder,
  aBuilderTurn,
  aConversation,
  aDocument,
} from '../../../support/workflow-builder';
import { aGraph, aNode } from '../../../support/workflow-graph';

const watched: { id: string; listener: BuilderWatchListener }[] = [];

vi.mock('@/features/workflow-editor/services/workflow-builder.service', async (original) => ({
  ...(await original<
    typeof import('@/features/workflow-editor/services/workflow-builder.service')
  >()),
  watchBuilderConversation: (id: string, listener: BuilderWatchListener) => {
    watched.push({ id, listener });
    return () => undefined;
  },
}));

describe('a conversation of each purpose — plan 41, B-09, B-12, B-14', () => {
  let post: ReturnType<typeof vi.spyOn>;
  let remove: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.spyOn(api, 'get').mockResolvedValue(aConversation() as never);
    remove = vi.spyOn(api, 'delete').mockResolvedValue(undefined);
    post = vi
      .spyOn(api, 'post')
      .mockImplementation(
        (path: string) =>
          Promise.resolve(
            path.endsWith('/turns') ? aConversation({ state: 'thinking' }) : aConversation(),
          ) as never,
      );
  });

  afterEach(() => {
    watched.splice(0);
    vi.restoreAllMocks();
  });

  const bodies = () => post.mock.calls.map((call: unknown[]) => call[1]);
  const mount = (workflowId: string | null = 'wf-1', adopted: string | null = null) =>
    renderHook(() => useBuilderConversation(workflowId, adopted), { wrapper: providers() });

  it('opens and sends the request pressed right after — S-55', async () => {
    const { result } = mount();
    act(() => {
      result.current.start('/srv/app', NO_AGENT, {
        first: { ask: { prompt: 'explain', intent: 'explain' }, yaml: 'now' },
      });
    });
    await waitFor(() => {
      expect(result.current.conversation?.state).toBe('thinking');
    });
    expect(bodies()).toEqual([
      {
        workflowId: 'wf-1',
        workspace: '/srv/app',
        engine: null,
        model: null,
        effort: null,
        locale: 'en',
      },
      { prompt: 'explain', yaml: 'now', intent: 'explain' },
    ]);
    expect(result.current.sentText).toBe('now');
  });

  it('opens on a run with no folder, and for a new workflow — D-05, D-06', async () => {
    const { result } = mount(null);
    act(() => {
      result.current.start(null, NO_AGENT, { purpose: 'diagnose', runId: 'r1' });
    });
    await waitFor(() => {
      expect(result.current.opening).toBe(false);
    });
    expect(bodies()[0]).toEqual({
      workflowId: null,
      workspace: null,
      engine: null,
      model: null,
      effort: null,
      locale: 'en',
      purpose: 'diagnose',
      runId: 'r1',
    });
  });

  it('sends one of two presses in the same instant — S-56', async () => {
    const { result } = mount();
    act(() => {
      result.current.start('/srv/app', NO_AGENT);
      result.current.start('/srv/app', NO_AGENT);
    });
    await waitFor(() => {
      expect(result.current.conversation).not.toBeNull();
    });
    act(() => {
      result.current.send({ prompt: 'p' }, '');
      result.current.send({ prompt: 'p' }, '');
    });
    await waitFor(() => {
      expect(result.current.conversation?.state).toBe('thinking');
    });
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('gives a refused request back, whether opening or sending was refused — S-63', async () => {
    const refusal = new AppError('WORKFLOW_BUILDER_ATTACHMENT_MISSING', 'k', 't', { file: 'a' });
    const ask = { prompt: 'p', attachments: ['a'] };
    post.mockRejectedValueOnce(refusal);
    const { result } = mount();
    act(() => {
      result.current.start('/srv/app', NO_AGENT, { first: { ask, yaml: '' } });
    });
    await waitFor(() => {
      expect(result.current.refused?.ask).toEqual(ask);
    });
    expect(result.current.error).toBe(refusal);

    // A refusal leaves the way free: the next press goes.
    act(() => {
      result.current.start('/srv/app', NO_AGENT);
    });
    await waitFor(() => {
      expect(result.current.conversation).not.toBeNull();
    });
    post.mockRejectedValueOnce(refusal);
    act(() => {
      result.current.send({ prompt: 'again' }, '');
    });
    await waitFor(() => {
      expect(result.current.refused?.ask).toEqual({ prompt: 'again' });
    });
    act(() => {
      result.current.end();
    });
    expect(result.current.refused).toBeNull();
  });

  it('goes on with a conversation opened elsewhere, and ends it with its screen — S-68', async () => {
    const { result, unmount } = mount('wf-1', 'c1');
    expect(result.current.loading).toBe(true);
    await waitFor(() => {
      expect(result.current.conversation?.id).toBe('c1');
    });
    expect(post).not.toHaveBeenCalled();
    act(() => {
      watched[0]?.listener.onConversation(aConversation());
    });
    unmount();
    expect(remove).toHaveBeenCalledWith('/workflow-builder/conversations/c1');
  });

  it('lets a conversation go without ending it — S-68', async () => {
    const { result, unmount } = mount();
    act(() => {
      result.current.start('/srv/app', NO_AGENT);
    });
    await waitFor(() => {
      expect(result.current.conversation).not.toBeNull();
    });
    act(() => {
      result.current.release();
    });
    unmount();
    expect(remove).not.toHaveBeenCalled();
  });
});

describe('the last proposal and its preview — plan 41, B-08', () => {
  const OLD = 'name: old\nsteps:\n  a:\n    action: notify\n';
  const NEW = 'name: old\nsteps:\n  b:\n    action: notify\n';
  const graph = aGraph([aNode('a', 'notify')], []);
  const proposed = (id = 't1') =>
    aConversation({
      turns: [
        aBuilderTurn({
          id,
          proposal: {
            yaml: NEW,
            valid: true,
            errors: [],
            rounds: 0,
            graph: aGraph([aNode('b', 'notify')], []),
          },
        }),
      ],
    });

  const mount = (initial: { text: string; sentText: string | null }) => {
    const document = aDocument(initial.text);
    const view = renderHook(
      (props: { text: string; sentText: string | null }) =>
        useProposal(
          aBuilder({ conversation: proposed(), sentText: props.sentText }),
          { ...document, text: props.text },
          graph,
        ),
      { initialProps: initial },
    );
    return { ...view, document };
  };

  it('opens, applies as the card does, and closes — S-50', () => {
    const { result, document } = mount({ text: OLD, sentText: OLD });
    expect(result.current.previewing).toBe(false);
    act(() => {
      result.current.preview(true);
    });
    expect(result.current.previewing).toBe(true);
    expect(result.current.diff?.steps).toMatchObject({ added: ['b'], removed: ['a'] });
    act(() => {
      result.current.apply();
    });
    expect(document.replace).toHaveBeenCalledWith(NEW);
    expect(result.current.previewing).toBe(false);
  });

  it('closes by itself when the text changes under it, and says so — S-51', () => {
    const { result, rerender } = mount({ text: OLD, sentText: OLD });
    act(() => {
      result.current.preview(true);
    });
    rerender({ text: `${OLD}# mine\n`, sentText: OLD });
    expect(result.current).toMatchObject({ previewing: false, previewLost: true, changed: true });
  });

  it('is gone once discarded, and has no preview once applied', () => {
    const { result, rerender } = mount({ text: OLD, sentText: null });
    act(() => {
      result.current.preview(true);
    });
    rerender({ text: NEW, sentText: null });
    expect(result.current).toMatchObject({ previewing: false, applied: true });
    act(() => {
      result.current.discard();
    });
    expect(result.current.proposal).toBeNull();
    act(() => {
      result.current.apply();
    });
    expect(result.current.applied).toBe(false);
  });
});

describe('the step the next request is about — plan 41, B-10', () => {
  it('follows a rename, says one deleted, and is let go — S-59, S-60', () => {
    const first = ['a', 'b'];
    const { result, rerender } = renderHook((names: readonly string[]) => useStepFocus(names), {
      initialProps: first,
    });
    act(() => {
      result.current.set('a');
    });
    rerender(['z', 'b']);
    expect(result.current.step).toBe('z');
    rerender(['z', 'b', 'c']);
    expect(result.current.step).toBe('z');
    rerender(['b', 'c']);
    expect(result.current).toMatchObject({ step: null, goneStep: 'z' });
    act(() => {
      result.current.set(null);
    });
    expect(result.current.goneStep).toBeNull();
  });
});
