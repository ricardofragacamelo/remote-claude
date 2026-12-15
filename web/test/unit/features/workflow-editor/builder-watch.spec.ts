import { describe, expect, it, vi } from 'vitest';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { watchBuilderConversation } from '@/features/workflow-editor/services/workflow-builder.service';
import { FakeSubscriptionTransport } from '../../../support/fake-subscription-transport';

const conversation = (
  state: WorkflowBuilderConversation['state'],
): WorkflowBuilderConversation => ({
  id: 'c1',
  workflowId: 'w1',
  sessionId: 's1',
  workspace: '/srv/app',
  model: null,
  state,
  round: 0,
  maxRounds: 3,
  endedReason: null,
  turns: [],
});

function watch() {
  const transport = new FakeSubscriptionTransport();
  const heard = { onConversation: vi.fn(), onStale: vi.fn(), onGone: vi.fn() };
  const stop = watchBuilderConversation('c1', heard, transport);
  transport.move('ready');
  const asked = transport.sentOf('workflowBuilder.watch').at(-1);
  return { transport, heard, stop, asked };
}

describe('the watch of a conversation with the assistant — plan 39, B-17', () => {
  it('asks for the conversation by its id, and takes it from the answer and each move — S-83', () => {
    const { transport, heard, asked } = watch();
    expect(asked).toMatchObject({ payload: { conversationId: 'c1' } });
    // An answer that is not a watch says nothing.
    transport.receive({ kind: 'ack', type: 'other', correlationId: asked?.id, payload: {} });
    expect(heard.onConversation).not.toHaveBeenCalled();

    transport.receive({
      kind: 'ack',
      type: 'workflowBuilder.watching',
      correlationId: asked?.id,
      payload: { watchId: 'w', conversation: conversation('thinking') },
    });
    transport.receive({
      kind: 'event',
      type: 'workflowBuilder.changed',
      seq: 1,
      payload: { watchId: 'w', conversation: conversation('ready') },
    });
    transport.receive({
      kind: 'event',
      type: 'workflowBuilder.changed',
      seq: 2,
      payload: { watchId: 'other', conversation: conversation('ended') },
    });
    transport.receive({ kind: 'event', type: 'workflowBuilder.changed', seq: 2, payload: {} });

    expect(heard.onConversation.mock.calls.map(([each]) => each.state)).toEqual([
      'thinking',
      'ready',
    ]);
  });

  it('says stale on a lost frame, and gone on a refusal — S-86, S-87', () => {
    const { transport, heard, asked } = watch();
    transport.receive({
      kind: 'ack',
      type: 'workflowBuilder.watching',
      correlationId: asked?.id,
      payload: { watchId: 'w', conversation: conversation('thinking') },
    });
    transport.receive({
      kind: 'event',
      type: 'workflowBuilder.changed',
      seq: 3,
      payload: { watchId: 'w', conversation: conversation('ready') },
    });
    expect(heard.onStale).toHaveBeenCalledOnce();

    const other = watch();
    other.transport.receive({
      kind: 'error',
      type: 'workflowBuilder.watch',
      correlationId: other.asked?.id,
      payload: { code: 'WORKFLOW_BUILDER_NOT_FOUND' },
    });
    expect(other.heard.onGone).toHaveBeenCalledOnce();
  });

  it('lets the watch go when stopped — S-88', () => {
    const { transport, stop, asked } = watch();
    transport.receive({
      kind: 'ack',
      type: 'workflowBuilder.watching',
      correlationId: asked?.id,
      payload: { watchId: 'w', conversation: conversation('idle') },
    });
    stop();
    expect(transport.sentOf('workflowBuilder.unwatch')).toEqual([
      expect.objectContaining({ payload: { watchId: 'w' } }),
    ]);
  });
});
