import { describe, expect, it, vi } from 'vitest';

import { WsClient } from '@/shared/api/ws-client';
import { SocketFactory } from '../../../support/fake-socket';

function aClient() {
  const sockets = new SocketFactory();
  const client = new WsClient({
    url: 'ws://backend.test/ws',
    accessToken: () => 'token',
    locale: () => 'en',
    appVersion: '0',
    connect: sockets.connect,
    schedule: () => () => undefined,
  });
  return { sockets, client };
}

function ready(limits: unknown) {
  return {
    v: 1,
    id: 'r',
    kind: 'ack',
    type: 'connection.ready',
    ts: 'x',
    payload: { connectionId: 'c', limits },
  };
}

describe('the socket and the terminal — plan 12, B-16, B-17', () => {
  it('keeps the limits the server announced, and nothing it did not say readably', () => {
    const { sockets, client } = aClient();
    expect(client.limits()).toBeNull();

    client.connect();
    sockets.latest.open();
    sockets.latest.receive(
      ready({ maxFrameBytes: 65_536, maxFramesPerSecond: 20, maxAttachedSessions: 8 }),
    );
    expect(client.limits()).toEqual({ maxFrameBytes: 65_536, maxFramesPerSecond: 20 });

    sockets.latest.receive(ready({ maxFrameBytes: 0, maxFramesPerSecond: 20 }));
    expect(client.limits()).toBeNull();
    sockets.latest.receive(ready(undefined));
    expect(client.limits()).toBeNull();
  });

  it('hands every terminal frame — acks and events — to whoever observes, never to a session', () => {
    const { sockets, client } = aClient();
    const observed = vi.fn();
    const sessions = vi.fn();
    client.observe(observed);
    client.onSessionFrame(sessions);
    client.connect();
    sockets.latest.open();
    sockets.latest.receive(ready({}));

    sockets.latest.receive({
      v: 1,
      id: 'a',
      kind: 'ack',
      type: 'terminal.opened',
      ts: 'x',
      correlationId: 'c1',
      payload: { terminalId: 't1' },
    });
    sockets.latest.receive({
      v: 1,
      id: 'b',
      kind: 'ack',
      type: 'terminal.attached',
      ts: 'x',
      payload: { terminalId: 't1' },
    });
    sockets.latest.receive({
      v: 1,
      id: 'c',
      kind: 'event',
      type: 'terminal.output',
      ts: 'x',
      seq: 1,
      payload: { terminalId: 't1', data: 'x' },
    });

    expect(observed.mock.calls.map(([frame]) => (frame as { type: string }).type)).toEqual([
      'terminal.opened',
      'terminal.attached',
      'terminal.output',
    ]);
    expect(sessions).not.toHaveBeenCalled();
  });
});
