import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { useQueuedAsks } from '@/features/workflow-editor/hooks/useQueuedAsks';
import type { Ask } from '@/features/workflow-editor/lib/quick-asks';
import { aConversation } from '../../../support/workflow-builder';

type State = WorkflowBuilderConversation['state'];

interface Props {
  readonly state: State;
  readonly sending: boolean;
  readonly failed: boolean;
}

/** The queue of a conversation in [state], with a spy for what it sends. */
function mount(initial: Partial<Props> = {}) {
  const send = vi.fn<(ask: Ask) => void>();
  const view = renderHook(
    ({ state, sending, failed }: Props) =>
      useQueuedAsks(aConversation({ state }), sending, failed, send),
    { initialProps: { state: 'ready', sending: false, failed: false, ...initial } },
  );
  const at = (props: Partial<Props>) => {
    view.rerender({ state: 'ready', sending: false, failed: false, ...props });
  };
  return { ...view, send, at };
}

const ask = (prompt: string): Ask => ({ prompt });

describe('the requests written while the assistant answers — plan 42, useQueuedAsks', () => {
  it('sends at once while nothing is under way', () => {
    const { result, send } = mount();
    act(() => {
      result.current.submit(ask('now'));
    });
    expect(send).toHaveBeenCalledWith(ask('now'));
    expect(result.current.queued).toEqual([]);
  });

  it('keeps what is written while it answers, in order, and sends one at a time after', () => {
    const { result, send, at } = mount({ state: 'thinking' });
    act(() => {
      result.current.submit(ask('one'));
      result.current.submit(ask('two'));
    });
    expect(send).not.toHaveBeenCalled();
    expect(result.current.queued).toEqual([ask('one'), ask('two')]);

    at({ state: 'ready' });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenLastCalledWith(ask('one'));
    expect(result.current.queued).toEqual([ask('two')]);

    // The one sent is not seen under way yet: the next waits for it.
    at({ state: 'ready' });
    expect(send).toHaveBeenCalledTimes(1);
    at({ state: 'ready', sending: true });
    at({ state: 'thinking' });
    expect(send).toHaveBeenCalledTimes(1);
    at({ state: 'ready' });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(ask('two'));
    expect(result.current.queued).toEqual([]);
  });

  it('queues behind the ones waiting even when nothing is under way', () => {
    const { result, send, at } = mount({ state: 'fixing' });
    act(() => {
      result.current.submit(ask('one'));
    });
    at({ state: 'ready', sending: true });
    act(() => {
      result.current.submit(ask('two'));
    });
    expect(result.current.queued).toEqual([ask('one'), ask('two')]);
    expect(send).not.toHaveBeenCalled();
  });

  it('takes one out of the queue, which then never goes', () => {
    const { result, send, at } = mount({ state: 'thinking' });
    act(() => {
      result.current.submit(ask('one'));
      result.current.submit(ask('two'));
      result.current.submit(ask('three'));
    });
    act(() => {
      result.current.remove(1);
    });
    expect(result.current.queued).toEqual([ask('one'), ask('three')]);
    at({ state: 'ready' });
    expect(send).toHaveBeenLastCalledWith(ask('one'));
    expect(send).not.toHaveBeenCalledWith(ask('two'));
  });

  it('stops on a failure, sends the next one written at once, and goes on once it clears', () => {
    const { result, send, at } = mount({ state: 'thinking' });
    act(() => {
      result.current.submit(ask('one'));
      result.current.submit(ask('two'));
    });
    at({ state: 'ready', failed: true });
    expect(send).not.toHaveBeenCalled();
    expect(result.current.queued).toEqual([ask('one'), ask('two')]);

    // By hand, past the queue stopped.
    act(() => {
      result.current.submit(ask('by hand'));
    });
    expect(send).toHaveBeenLastCalledWith(ask('by hand'));
    expect(result.current.queued).toEqual([ask('one'), ask('two')]);

    at({ state: 'ready' });
    expect(send).toHaveBeenLastCalledWith(ask('one'));
  });

  it('forgets the queue when the conversation ends, and sends nothing of it', () => {
    const { result, send, at } = mount({ state: 'thinking' });
    act(() => {
      result.current.submit(ask('one'));
    });
    at({ state: 'ended' });
    expect(result.current.queued).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });
});
