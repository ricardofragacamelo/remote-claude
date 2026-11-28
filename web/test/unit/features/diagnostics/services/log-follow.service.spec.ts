import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { followLogs } from '@/features/diagnostics/services/log-follow.service';
import type { LogFollowSubscriber } from '@/features/diagnostics/services/log-follow.service';
import type { SubscriptionTransport } from '@/shared/api/socket-subscriptions';
import type { ConnectionStatus } from '@/shared/api/ws-client';
import { anEntry } from '../../../../support/logs';

const AT = '2026-11-28T12:00:00.000Z';

/** A socket client a test drives: what it sent, and frames it is told arrived. */
class FakeTransport implements SubscriptionTransport {
  readonly sent: { type: string; payload: Readonly<Record<string, unknown>>; id: string }[] = [];
  private status: ConnectionStatus = 'idle';
  readonly listeners = new Set<(frame: Envelope) => void>();
  readonly watchers = new Set<(status: ConnectionStatus) => void>();
  private next = 0;

  issue(type: string, payload: Readonly<Record<string, unknown>>): string | null {
    if (this.status !== 'ready') return null;
    this.next += 1;
    const id = `cmd-${String(this.next)}`;
    this.sent.push({ type, payload, id });
    return id;
  }

  command(type: string, payload: Readonly<Record<string, unknown>>): boolean {
    return this.issue(type, payload) !== null;
  }

  observe(listener: (frame: Envelope) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onStatus(watcher: (status: ConnectionStatus) => void): () => void {
    this.watchers.add(watcher);
    watcher(this.status);
    return () => this.watchers.delete(watcher);
  }

  move(status: ConnectionStatus): void {
    this.status = status;
    for (const watcher of [...this.watchers]) watcher(status);
  }

  receive(frame: Readonly<Record<string, unknown>>): void {
    const whole = { v: 1, id: 'srv', kind: 'event', type: 'x', ts: AT, ...frame } as Envelope;
    for (const listener of [...this.listeners]) listener(whole);
  }

  follows() {
    return this.sent.filter((frame) => frame.type === 'diag.logs.follow');
  }

  unfollows() {
    return this.sent.filter((frame) => frame.type === 'diag.logs.unfollow');
  }

  following(followId = 'l1', correlationId = this.follows().at(-1)?.id): void {
    this.receive({
      kind: 'ack',
      type: 'diag.logs.following',
      correlationId,
      payload: { followId },
    });
  }

  appended(followId: string, seq: number, extra: Record<string, unknown> = {}): void {
    this.receive({
      type: 'diag.logs.appended',
      seq,
      payload: { followId, entries: [anEntry(seq)], lastCursor: `e7.${String(seq)}`, ...extra },
    });
  }

  reset(followId: string, seq: number, reason: string): void {
    this.receive({ type: 'diag.logs.reset', seq, payload: { followId, reason } });
  }

  refused(code = 'DIAG_LOG_FOLLOW_LIMIT'): void {
    this.receive({
      kind: 'error',
      type: 'error',
      correlationId: this.follows().at(-1)?.id,
      payload: { code, messageKey: 'diagnostics.error.followLimit', params: { limit: 2 } },
    });
  }
}

function subscriber(): { [K in keyof LogFollowSubscriber]: Mock<LogFollowSubscriber[K]> } {
  return {
    onFollowing: vi.fn<LogFollowSubscriber['onFollowing']>(),
    onBatch: vi.fn<LogFollowSubscriber['onBatch']>(),
    onReset: vi.fn<LogFollowSubscriber['onReset']>(),
    onInterrupted: vi.fn<LogFollowSubscriber['onInterrupted']>(),
    onRefused: vi.fn<LogFollowSubscriber['onRefused']>(),
    onLost: vi.fn<LogFollowSubscriber['onLost']>(),
  };
}

function ready(): FakeTransport {
  const transport = new FakeTransport();
  transport.move('ready');
  return transport;
}

describe('following the backend’s log over the socket — plan 18, B-19, D-04', () => {
  it('follows from the page’s last cursor with the view’s filter, and hands each lot on', () => {
    const transport = ready();
    const listener = subscriber();
    followLogs({ level: 'warn' }, 'e7.10', listener, transport);

    expect(transport.follows()[0]?.payload).toEqual({
      filter: { level: 'warn' },
      afterCursor: 'e7.10',
    });

    transport.following();
    transport.appended('l1', 1, { gap: 3 });
    transport.appended('l1', 2);

    expect(listener.onFollowing).toHaveBeenCalledTimes(1);
    expect(listener.onBatch).toHaveBeenNthCalledWith(1, {
      entries: [anEntry(1)],
      lastCursor: 'e7.1',
      gap: 3,
    });
    expect(listener.onBatch).toHaveBeenNthCalledWith(2, expect.objectContaining({ gap: 0 }));
  });

  it('follows only what comes next when it has no cursor, and waits for the socket to be ready', () => {
    const transport = new FakeTransport();
    followLogs({}, null, subscriber(), transport);

    expect(transport.follows()).toHaveLength(0);
    transport.move('ready');
    expect(transport.follows()[0]?.payload).toEqual({ filter: {} });
  });

  it('ignores another subscription’s frames, frames before its answer, and a frame applied already', () => {
    const transport = ready();
    const listener = subscriber();
    followLogs({}, null, listener, transport);

    transport.appended('l1', 1);
    transport.following('l1', 'someone-else');
    transport.following();
    transport.appended('l9', 1);
    transport.appended('l1', 1);
    transport.appended('l1', 1);
    transport.receive({ type: 'diag.logs.appended', seq: 2, payload: { nope: true } });
    transport.receive({
      type: 'diag.logs.appended',
      payload: { followId: 'l1', entries: [], lastCursor: 'e7.0' },
    });
    transport.receive({ kind: 'ack', type: 'diag.logs.following', payload: { followId: 'l1' } });

    expect(listener.onBatch).toHaveBeenCalledTimes(1);
    expect(listener.onFollowing).toHaveBeenCalledTimes(1);
  });

  it('lets go and asks for a reread when a frame is lost — a hole in its seq', () => {
    const transport = ready();
    const listener = subscriber();
    followLogs({}, null, listener, transport);
    transport.following();

    transport.appended('l1', 1);
    transport.appended('l1', 3);

    expect(listener.onLost).toHaveBeenCalledTimes(1);
    expect(transport.unfollows()[0]?.payload).toEqual({ followId: 'l1' });
    expect(listener.onBatch).toHaveBeenCalledTimes(1);
  });

  it('draws a restart and goes on; a buffer switched off ends it — S-69', () => {
    const transport = ready();
    const listener = subscriber();
    followLogs({}, null, listener, transport);
    transport.following();

    transport.reset('l1', 1, 'restarted');
    transport.appended('l1', 2);
    transport.reset('l1', 3, 'disabled');
    transport.appended('l1', 4);
    transport.reset('l1', 5, 'nonsense');

    expect(listener.onReset).toHaveBeenNthCalledWith(1, 'restarted');
    expect(listener.onReset).toHaveBeenNthCalledWith(2, 'disabled');
    expect(listener.onBatch).toHaveBeenCalledTimes(1);

    transport.move('reconnecting');
    transport.move('ready');
    expect(transport.follows()).toHaveLength(1);
  });

  it('follows again from the last cursor when the socket comes back, without hammering — S-70', () => {
    const transport = ready();
    const listener = subscriber();
    followLogs({}, 'e7.0', listener, transport);
    transport.following();
    transport.appended('l1', 1);

    transport.move('reconnecting');
    transport.move('closed');
    expect(listener.onInterrupted).toHaveBeenCalledTimes(1);

    transport.move('ready');
    transport.move('ready');
    expect(transport.follows()).toHaveLength(2);
    expect(transport.follows()[1]?.payload).toEqual({ filter: {}, afterCursor: 'e7.1' });

    transport.following('l2');
    transport.appended('l2', 1);
    expect(listener.onBatch).toHaveBeenCalledTimes(2);
  });

  it('says a refusal and never retries it by itself — S-70', () => {
    const transport = ready();
    const listener = subscriber();
    followLogs({}, null, listener, transport);

    transport.receive({ kind: 'error', type: 'error', correlationId: 'other', payload: {} });
    transport.receive({ kind: 'event', type: 'session.x', correlationId: 'cmd-1', payload: {} });
    transport.refused();

    expect(listener.onRefused).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'DIAG_LOG_FOLLOW_LIMIT', params: { limit: 2 } }),
    );

    transport.move('reconnecting');
    transport.move('ready');
    expect(transport.follows()).toHaveLength(1);
    expect(listener.onInterrupted).not.toHaveBeenCalled();
  });

  it('unfollows on release — once —, and stops listening', () => {
    const transport = ready();
    const listener = subscriber();
    const release = followLogs({}, null, listener, transport);
    transport.following();

    release();
    release();

    expect(transport.unfollows()).toHaveLength(1);
    expect(transport.listeners.size).toBe(0);
    expect(transport.watchers.size).toBe(0);
  });

  it('unfollows an answer that arrives after the release, and tells nobody', () => {
    const transport = ready();
    const listener = subscriber();
    const release = followLogs({}, null, listener, transport);

    release();
    expect(transport.unfollows()).toHaveLength(0);

    transport.following('late');
    expect(transport.unfollows()[0]?.payload).toEqual({ followId: 'late' });
    expect(listener.onFollowing).not.toHaveBeenCalled();
    expect(transport.listeners.size).toBe(0);
  });

  it('lets go of a refusal or a dropped socket that answer a released follow', () => {
    const refused = ready();
    const listener = subscriber();
    followLogs({}, null, listener, refused)();
    refused.refused();
    expect(listener.onRefused).not.toHaveBeenCalled();
    expect(refused.listeners.size).toBe(0);

    const dropped = ready();
    followLogs({}, null, listener, dropped)();
    dropped.move('reconnecting');
    expect(listener.onInterrupted).not.toHaveBeenCalled();
    expect(dropped.listeners.size).toBe(0);
  });
});
