import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import { TerminalRegistry } from '@application/terminal';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { TerminalHub } from '@infra/websocket/terminal-hub';
import { TerminalWatcherTracker } from '@infra/websocket/terminal-watcher-tracker';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import type { Sendable } from '@infra/websocket/connection-registry';
import { aTerminal, STARTED_AT, TERMINAL_ID } from '../../../support/builders/terminal.builder';
import { FakePtyHandle } from '../../../support/fakes/fake-pty';
import { FakeTerminalMirror } from '../../../support/fakes/fake-terminal-mirror';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const OWNER = UserId.create('auth|owner');

function spySocket(): Sendable {
  return { send: () => undefined, close: () => undefined };
}

function setUp(now: Date) {
  const connections = new ConnectionRegistry();
  const log = new RecordingLogger();
  const frames = new FrameBuilder(new FixedClock(now), new SequentialIds());
  const sessionHub = new SessionHub(connections, new EventBuffer(1), frames, log.logger);
  const hub = new TerminalHub(connections, frames, sessionHub, log.logger);
  const registry = new TerminalRegistry({ maxPerUser: 5, maxConcurrent: 20 });
  const clock = new FixedClock(now);
  const tracker = new TerminalWatcherTracker(connections, hub, registry, clock);

  return { connections, hub, registry, clock, tracker };
}

describe('TerminalWatcherTracker — plan 12, D-06, B-11', () => {
  it('moves a terminal to detached when its one watcher disconnects', () => {
    const { connections, hub, registry, tracker } = setUp(STARTED_AT);
    tracker.onApplicationBootstrap();
    connections.register('c1', spySocket());
    hub.takeOver(TERMINAL_ID, 'c1');
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    connections.remove('c1');

    expect(terminal.status).toBe('detached');
    expect(hub.isCurrentWatcher(TERMINAL_ID, 'c1')).toBe(false);
  });

  it('starts the grace clock at the instant the watcher left', () => {
    const now = new Date(STARTED_AT.getTime() + 12_345);
    const { connections, hub, registry, tracker } = setUp(now);
    connections.register('c1', spySocket());
    hub.takeOver(TERMINAL_ID, 'c1');
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    tracker.connectionRemoved('c1');

    expect(terminal.isDetachedFor(0, now)).toBe(true);
    expect(terminal.isDetachedFor(1, now)).toBe(false);
  });

  it('never touches a terminal this connection did not watch', () => {
    const { connections, registry, tracker } = setUp(STARTED_AT);
    tracker.onApplicationBootstrap();
    connections.register('c1', spySocket());
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    connections.remove('c1');

    expect(terminal.status).toBe('running');
  });

  it('a reattach elsewhere never goes through detached — the takeover replaces the watcher directly', () => {
    const { connections, hub, registry, tracker } = setUp(STARTED_AT);
    tracker.onApplicationBootstrap();
    connections.register('c1', spySocket());
    connections.register('c2', spySocket());
    hub.takeOver(TERMINAL_ID, 'c1');
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    // `takeOver` never removes `c1` from `ConnectionRegistry` — only a disconnect does — so this
    // tracker, which only hears `onRemoved`, never sees the eviction at all.
    hub.takeOver(TERMINAL_ID, 'c2');

    expect(terminal.status).toBe('running');
  });

  it('unsubscribes on module destroy', () => {
    const { connections, registry, tracker } = setUp(STARTED_AT);
    tracker.onApplicationBootstrap();
    tracker.onModuleDestroy();
    connections.register('c1', spySocket());
    const terminal = aTerminal({ ownerId: OWNER.value });
    terminal.moveTo('running');
    registry.add(
      { terminal, handle: new FakePtyHandle(), mirror: new FakeTerminalMirror() },
      OWNER,
    );

    connections.remove('c1');

    expect(terminal.status).toBe('running');
  });
});
