import { describe, expect, it, vi } from 'vitest';

import { followAudit } from '@/features/audit/services/audit-follow.service';
import { FakeSubscriptionTransport } from '../../../../support/fake-subscription-transport';

/** The trail's own frames, over the transport a test drives. */
class FakeTransport extends FakeSubscriptionTransport {
  following(followId = 'f1', correlationId = this.sentOf('audit.follow').at(-1)?.id): void {
    this.receive({
      kind: 'ack',
      type: 'audit.following',
      correlationId,
      payload: { followId, head: 'a.10.2' },
    });
  }

  appended(
    followId: string,
    seq: number,
    changes: ('new' | 'updated')[],
    head = `a.${String(10 + seq)}.2`,
  ): void {
    this.receive({
      type: 'audit.appended',
      seq,
      payload: {
        followId,
        head,
        notices: changes.map((change, index) => ({ source: 'entries', seq: 10 + index, change })),
      },
    });
  }

  reset(followId: string, seq: number): void {
    this.receive({ type: 'audit.reset', seq, payload: { followId, reason: 'gap' } });
  }
}

function listener() {
  return { onArrival: vi.fn(), onStale: vi.fn() };
}

/** The live trail on the socket — plan 14, B-24, D-12. */
describe('following the trail', () => {
  it('asks once the socket is ready, from the head of the list, and counts what is new and what changed', () => {
    const transport = new FakeTransport();
    const heard = listener();
    followAudit('a.10.2', heard, transport);
    expect(transport.sentOf('audit.follow')).toHaveLength(0);

    transport.move('ready');
    transport.following();
    transport.appended('f1', 1, ['new', 'updated', 'new']);

    expect(transport.sentOf('audit.follow')[0]?.payload).toEqual({ after: 'a.10.2' });
    expect(heard.onArrival).toHaveBeenCalledWith({ added: 2, updated: 1, head: 'a.11.2' });
  });

  it('ignores the frames of a follow that is not its own, and a frame it already had', () => {
    const transport = new FakeTransport();
    const heard = listener();
    followAudit('a.10.2', heard, transport);
    transport.move('ready');
    transport.following('f1', 'somebody-else');
    transport.following();

    transport.appended('other', 1, ['new']);
    transport.appended('f1', 1, ['new']);
    transport.appended('f1', 1, ['new']);

    expect(heard.onArrival).toHaveBeenCalledTimes(1);
  });

  it('a hole in the seq, or a reset, is a stale list: it lets go and says so — S-161', () => {
    const lost = new FakeTransport();
    const heardLost = listener();
    followAudit('a.10.2', heardLost, lost);
    lost.move('ready');
    lost.following();
    lost.appended('f1', 2, ['new']);

    const reset = new FakeTransport();
    const heardReset = listener();
    followAudit('a.10.2', heardReset, reset);
    reset.move('ready');
    reset.following();
    reset.reset('f1', 1);

    expect(heardLost.onStale).toHaveBeenCalledTimes(1);
    expect(lost.sentOf('audit.unfollow')[0]?.payload).toEqual({ followId: 'f1' });
    expect(heardReset.onStale).toHaveBeenCalledTimes(1);
    expect(heardLost.onArrival).not.toHaveBeenCalled();
  });

  it('a reconnection follows again from the last head heard — nothing lost, nothing twice', () => {
    const transport = new FakeTransport();
    followAudit('a.10.2', listener(), transport);
    transport.move('ready');
    transport.following();
    transport.appended('f1', 1, ['new'], 'a.11.2');

    transport.move('connecting');
    transport.move('ready');

    expect(transport.sentOf('audit.follow').map((frame) => frame.payload)).toEqual([
      { after: 'a.10.2' },
      { after: 'a.11.2' },
    ]);
  });

  it('stopping unfollows what it follows, and nothing at all before the ack', () => {
    const early = new FakeTransport();
    const stopEarly = followAudit('a.10.2', listener(), early);
    early.move('ready');
    stopEarly();

    const transport = new FakeTransport();
    const stop = followAudit('a.10.2', listener(), transport);
    transport.move('ready');
    transport.following();
    stop();
    transport.appended('f1', 1, ['new']);

    expect(early.sentOf('audit.unfollow')).toHaveLength(0);
    expect(transport.sentOf('audit.unfollow')[0]?.payload).toEqual({ followId: 'f1' });
    expect(transport.listeners.size).toBe(0);
  });

  it('a stale follow does not ask again when the socket comes back', () => {
    const transport = new FakeTransport();
    followAudit('a.10.2', listener(), transport);
    transport.move('ready');
    transport.following();
    transport.reset('f1', 1);

    transport.move('connecting');
    transport.move('ready');

    expect(transport.sentOf('audit.follow')).toHaveLength(1);
  });
});
