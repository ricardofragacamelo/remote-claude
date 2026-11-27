import { beforeEach, describe, expect, it } from 'vitest';

import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import type { Sendable } from '@infra/websocket/connection-registry';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { TerminalHub } from '@infra/websocket/terminal-hub';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

/** A socket that keeps what it was sent. */
function spySocket(): Sendable & { sent: string[] } {
  const sent: string[] = [];
  return { sent, send: (data: string) => sent.push(data), close: () => undefined };
}

/** A socket whose `bufferedAmount` the test controls, for D-05's flow control. */
function backedUpSocket(bufferedAmount: number): Sendable {
  return { send: () => undefined, close: () => undefined, bufferedAmount };
}

describe('TerminalHub — plan 12, D-07, F1 · B-10', () => {
  let registry: ConnectionRegistry;
  let log: RecordingLogger;
  let hub: TerminalHub;

  beforeEach(() => {
    registry = new ConnectionRegistry();
    log = new RecordingLogger();
    const frames = new FrameBuilder(
      new FixedClock(new Date('2026-11-20T12:00:00.000Z')),
      new SequentialIds(),
    );
    // `TerminalHub` only ever calls `.deliver`, which has nothing session-specific in it — a real
    // `SessionHub` over an empty buffer is simpler than a hand-rolled stand-in for one method.
    const sessionHub = new SessionHub(registry, new EventBuffer(1), frames, log.logger);
    hub = new TerminalHub(registry, frames, sessionHub, log.logger);
  });

  it('never delivers before anybody attaches, but still counts seq', () => {
    hub.publish('t1', { type: 'terminal.output', payload: { data: 'x' } });

    expect(hub.currentSeq('t1')).toBe(1);
  });

  it('delivers to whoever currently watches, numbered from 1, with no sessionId on the frame', () => {
    const socket = spySocket();
    registry.register('c1', socket);
    hub.takeOver('t1', 'c1');

    hub.publish('t1', { type: 'terminal.output', payload: { terminalId: 't1', data: 'x' } });

    expect(socket.sent).toHaveLength(1);
    const frame = JSON.parse(socket.sent[0] ?? '{}') as Record<string, unknown>;
    expect(frame['seq']).toBe(1);
    expect(frame).not.toHaveProperty('sessionId');
  });

  it('numbers strictly upwards, per terminal, independent of other terminals', () => {
    hub.publish('t1', { type: 'terminal.output', payload: {} });
    hub.publish('t2', { type: 'terminal.output', payload: {} });
    hub.publish('t1', { type: 'terminal.output', payload: {} });

    expect(hub.currentSeq('t1')).toBe(2);
    expect(hub.currentSeq('t2')).toBe(1);
  });

  it('reaches only the one connection currently watching, never a connection watching another terminal', () => {
    const watching = spySocket();
    const elsewhere = spySocket();
    registry.register('c1', watching);
    registry.register('c2', elsewhere);
    hub.takeOver('t1', 'c1');
    hub.takeOver('t2', 'c2');

    hub.publish('t1', { type: 'terminal.output', payload: {} });

    expect(watching.sent).toHaveLength(1);
    expect(elsewhere.sent).toHaveLength(0);
  });

  it('takeOver with nobody watching yet is silent — nothing to evict', () => {
    const socket = spySocket();
    registry.register('c1', socket);

    expect(() => hub.takeOver('t1', 'c1')).not.toThrow();
    expect(socket.sent).toHaveLength(0);
  });

  it('reattaching the same connection again is a no-op, not a self-eviction', () => {
    const socket = spySocket();
    registry.register('c1', socket);
    hub.takeOver('t1', 'c1');

    hub.takeOver('t1', 'c1');

    expect(socket.sent).toHaveLength(0);
  });

  it('takeOver from another connection sends the old one terminal.detached, attachedElsewhere — S-86', () => {
    const first = spySocket();
    const second = spySocket();
    registry.register('c1', first);
    registry.register('c2', second);
    hub.takeOver('t1', 'c1');

    hub.takeOver('t1', 'c2');

    expect(first.sent).toHaveLength(1);
    const frame = JSON.parse(first.sent[0] ?? '{}') as {
      type: string;
      payload: Record<string, unknown>;
    };
    expect(frame.type).toBe('terminal.detached');
    expect(frame.payload).toEqual({ terminalId: 't1', reason: 'attachedElsewhere' });
  });

  it('the new watcher receives output after a takeover; the evicted one does not', () => {
    const first = spySocket();
    const second = spySocket();
    registry.register('c1', first);
    registry.register('c2', second);
    hub.takeOver('t1', 'c1');

    hub.takeOver('t1', 'c2');
    hub.publish('t1', { type: 'terminal.output', payload: {} });

    expect(second.sent).toHaveLength(1);
    expect(first.sent).toHaveLength(1); // only the earlier terminal.detached, not the output
  });

  it('takeOver from a connection that already disconnected evicts nobody, and does not throw', () => {
    const socket = spySocket();
    const connection = registry.register('c1', socket);
    hub.takeOver('t1', 'c1');
    registry.remove(connection.id);

    expect(() => hub.takeOver('t1', 'c2')).not.toThrow();
  });

  it('detach stops delivery to that connection once it explicitly detaches', () => {
    const socket = spySocket();
    registry.register('c1', socket);
    hub.takeOver('t1', 'c1');

    hub.detach('t1', 'c1');
    hub.publish('t1', { type: 'terminal.output', payload: {} });

    expect(socket.sent).toHaveLength(0);
  });

  it('detach of a connection that is not the current watcher is a no-op', () => {
    const socket = spySocket();
    registry.register('c1', socket);
    hub.takeOver('t1', 'c1');

    hub.detach('t1', 'c2');
    hub.publish('t1', { type: 'terminal.output', payload: {} });

    expect(socket.sent).toHaveLength(1);
  });

  it('forget drops both the seq and the current watcher of a terminal', () => {
    const socket = spySocket();
    registry.register('c1', socket);
    hub.takeOver('t1', 'c1');
    hub.publish('t1', { type: 'terminal.output', payload: {} });

    hub.forget('t1');

    expect(hub.currentSeq('t1')).toBe(0);
    hub.publish('t1', { type: 'terminal.output', payload: {} });
    expect(socket.sent).toHaveLength(1); // the forgotten watcher is not delivered to again
  });

  it('isCurrentWatcher is true only for the connection that currently watches — plan 12, D-07', () => {
    registry.register('c1', spySocket());
    registry.register('c2', spySocket());
    hub.takeOver('t1', 'c1');

    expect(hub.isCurrentWatcher('t1', 'c1')).toBe(true);
    expect(hub.isCurrentWatcher('t1', 'c2')).toBe(false);
  });

  it('isCurrentWatcher is false for a terminal nobody has attached to', () => {
    expect(hub.isCurrentWatcher('t1', 'c1')).toBe(false);
  });

  it('watchedBy lists every terminal one connection currently watches — plan 12, B-11', () => {
    registry.register('c1', spySocket());
    registry.register('c2', spySocket());
    hub.takeOver('t1', 'c1');
    hub.takeOver('t2', 'c1');
    hub.takeOver('t3', 'c2');

    expect(hub.watchedBy('c1').sort()).toEqual(['t1', 't2']);
    expect(hub.watchedBy('c2')).toEqual(['t3']);
  });

  it('watchedBy is empty for a connection watching nothing', () => {
    registry.register('c1', spySocket());
    expect(hub.watchedBy('c1')).toEqual([]);
  });

  it('watchedBy drops a terminal once another connection takes it over', () => {
    registry.register('c1', spySocket());
    registry.register('c2', spySocket());
    hub.takeOver('t1', 'c1');

    hub.takeOver('t1', 'c2');

    expect(hub.watchedBy('c1')).toEqual([]);
    expect(hub.watchedBy('c2')).toEqual(['t1']);
  });

  it('bufferedBytes is 0 for a terminal nobody watches — D-05', () => {
    expect(hub.bufferedBytes('t1')).toBe(0);
  });

  it('bufferedBytes reads the current watcher socket — D-05, S-56', () => {
    registry.register('c1', backedUpSocket(4_096));
    hub.takeOver('t1', 'c1');

    expect(hub.bufferedBytes('t1')).toBe(4_096);
  });

  it('bufferedBytes is 0 once the watcher detaches', () => {
    registry.register('c1', backedUpSocket(4_096));
    hub.takeOver('t1', 'c1');

    hub.detach('t1', 'c1');

    expect(hub.bufferedBytes('t1')).toBe(0);
  });
});
