import { describe, expect, it } from 'vitest';

import { HubTerminalBroadcaster } from '@adapter/outbound/terminal/hub-terminal.broadcaster';
import { TerminalId } from '@domain/terminal';
import type { TerminalHub } from '@infra/websocket/terminal-hub';

const TERMINAL_ID = '01J0TRM789ABCDEFGHJKMNPQRS';

function fakeHub(): TerminalHub & { published: unknown[] } {
  const published: unknown[] = [];
  return {
    published,
    publish: (terminalId: string, draft: unknown) => {
      published.push({ terminalId, draft });
    },
    currentSeq: (terminalId: string) => (terminalId === TERMINAL_ID ? 3 : 0),
    bufferedBytes: (terminalId: string) => (terminalId === TERMINAL_ID ? 4_096 : 0),
    watcherOf: (terminalId: string) => (terminalId === TERMINAL_ID ? 'c1' : null),
    detach: (terminalId: string, connectionId: string) => {
      published.push({ detached: terminalId, connectionId });
    },
  } as unknown as TerminalHub & { published: unknown[] };
}

describe('HubTerminalBroadcaster — plan 12, F1 · B-10', () => {
  it('publishes over the hub, by the terminal id value', () => {
    const hub = fakeHub();
    const broadcaster = new HubTerminalBroadcaster(hub);

    broadcaster.publish(TerminalId.create(TERMINAL_ID), {
      type: 'terminal.output',
      payload: { data: 'x' },
    });

    expect(hub.published).toEqual([
      { terminalId: TERMINAL_ID, draft: { type: 'terminal.output', payload: { data: 'x' } } },
    ]);
  });

  it('reads the current seq from the hub, by the terminal id value', () => {
    const hub = fakeHub();
    const broadcaster = new HubTerminalBroadcaster(hub);

    expect(broadcaster.currentSeq(TerminalId.create(TERMINAL_ID))).toBe(3);
  });

  it('reads the buffered bytes from the hub, by the terminal id value — D-05', () => {
    const hub = fakeHub();
    const broadcaster = new HubTerminalBroadcaster(hub);

    expect(broadcaster.bufferedBytes(TerminalId.create(TERMINAL_ID))).toBe(4_096);
  });

  it('reads the watcher, and releases it, by the terminal id value — B-12, S-141', () => {
    const hub = fakeHub();
    const broadcaster = new HubTerminalBroadcaster(hub);
    const id = TerminalId.create(TERMINAL_ID);

    expect(broadcaster.watcherOf(id)).toBe('c1');
    broadcaster.release(id, 'c1');

    expect(hub.published).toEqual([{ detached: TERMINAL_ID, connectionId: 'c1' }]);
  });
});
