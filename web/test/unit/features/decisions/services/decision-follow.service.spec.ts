import { describe, expect, it, vi } from 'vitest';

import { followDecisions } from '@/features/decisions/services/decision-follow.service';
import { FakeSubscriptionTransport } from '../../../../support/fake-subscription-transport';
import { aDecisionPayload } from '../../../../support/decisions';

function aFollow() {
  const transport = new FakeSubscriptionTransport();
  const onChange = vi.fn();
  const onStale = vi.fn();
  const stop = followDecisions({ onChange, onStale }, transport);
  return { transport, onChange, onStale, stop };
}

/** Acknowledges the last `decision.follow` with a follow id. */
function acknowledge(transport: FakeSubscriptionTransport, followId: string): void {
  const asked = transport.sent.findLast((frame) => frame.type === 'decision.follow');
  transport.receive({
    kind: 'ack',
    type: 'decision.following',
    correlationId: asked?.id,
    payload: { followId },
  });
}

describe('following the box — B-12, D-03', () => {
  it('follows once the socket is ready, and hands each change on in order — S-68', () => {
    const { transport, onChange, onStale } = aFollow();
    expect(transport.sent).toEqual([]);

    transport.move('ready');
    acknowledge(transport, 'f1');
    transport.receive({
      type: 'decision.opened',
      seq: 1,
      payload: { followId: 'f1', decision: aDecisionPayload('d1') },
    });
    transport.receive({
      type: 'decision.answered',
      seq: 2,
      payload: { followId: 'f1', decision: aDecisionPayload('d1', { status: 'answered' }) },
    });
    transport.receive({
      type: 'decision.superseded',
      seq: 3,
      payload: { followId: 'f1', decision: aDecisionPayload('d2', { status: 'superseded' }) },
    });

    expect(
      onChange.mock.calls.map(([change, decision]) => [change, (decision as { id: string }).id]),
    ).toEqual([
      ['opened', 'd1'],
      ['answered', 'd1'],
      ['superseded', 'd2'],
    ]);
    expect(onStale).not.toHaveBeenCalled();
  });

  it('ignores another follow, an unknown frame and a malformed payload', () => {
    const { transport, onChange } = aFollow();
    transport.move('ready');
    acknowledge(transport, 'f1');

    transport.receive({
      type: 'decision.opened',
      seq: 1,
      payload: { followId: 'other', decision: aDecisionPayload('d1') },
    });
    transport.receive({ type: 'audit.appended', seq: 1, payload: { followId: 'f1' } });
    transport.receive({ type: 'decision.opened', seq: 1, payload: { followId: 'f1' } });
    transport.receive({
      kind: 'ack',
      type: 'decision.following',
      correlationId: 'nope',
      payload: { followId: 'f9' },
    });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('says the box is stale on a hole in the seq and after following again — S-69', () => {
    const { transport, onChange, onStale } = aFollow();
    transport.move('ready');
    acknowledge(transport, 'f1');

    transport.receive({
      type: 'decision.opened',
      seq: 2,
      payload: { followId: 'f1', decision: aDecisionPayload('d1') },
    });
    expect(onStale).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();

    transport.move('reconnecting');
    transport.move('ready');
    acknowledge(transport, 'f2');
    expect(onStale).toHaveBeenCalledTimes(2);
  });

  it('unfollows when stopped, and says nothing when it never followed', () => {
    const followed = aFollow();
    followed.transport.move('ready');
    acknowledge(followed.transport, 'f1');
    followed.stop();
    expect(followed.transport.sent.at(-1)).toMatchObject({
      type: 'decision.unfollow',
      payload: { followId: 'f1' },
    });

    const never = aFollow();
    never.stop();
    expect(never.transport.sent).toEqual([]);
  });
});
