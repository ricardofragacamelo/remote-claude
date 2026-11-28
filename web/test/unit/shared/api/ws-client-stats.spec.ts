import { beforeEach, describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION } from '@remote-claude/contracts';

import { WsClient } from '@/shared/api/ws-client';
import { ManualScheduler, SocketFactory } from '../../../support/fake-socket';

/** A `connection.ready` at `ts`, with what the server says of itself. */
function readyAt(ts: string, payload: Record<string, unknown>): Record<string, unknown> {
  return { v: 1, id: 'srv-ready', kind: 'ack', type: 'connection.ready', ts, payload };
}

describe('WsClient — what it knows of its connection (plan 18, S-113)', () => {
  let sockets: SocketFactory;
  let client: WsClient;
  let now: number;

  beforeEach(() => {
    sockets = new SocketFactory();
    now = Date.parse('2026-11-28T12:00:00.000Z');
    client = new WsClient({
      url: 'ws://backend.test/ws',
      accessToken: () => 'token-1',
      locale: () => 'en',
      appVersion: '0.0.0-test',
      connect: sockets.connect,
      schedule: new ManualScheduler().schedule,
      random: () => 0.5,
      now: () => now,
    });
  });

  it('knows nothing of the server before a connection.ready', () => {
    expect(client.stats()).toEqual({
      protocol: PROTOCOL_VERSION,
      serverVersion: null,
      connectedSince: null,
      reconnections: 0,
      lastGapAt: null,
      clockOffsetMs: null,
      limits: null,
    });
  });

  it('keeps the version, since when, the limits and the clock difference the server said', () => {
    client.connect();
    sockets.latest.open();
    sockets.latest.receive(
      readyAt('2026-11-28T12:00:01.500Z', {
        connectionId: 'c1',
        serverVersion: '1.2.3',
        limits: { maxFrameBytes: 65536, maxFramesPerSecond: 20, label: 'not a number' },
      }),
    );

    expect(client.stats()).toMatchObject({
      serverVersion: '1.2.3',
      connectedSince: now,
      reconnections: 0,
      clockOffsetMs: 1_500,
      limits: { maxFrameBytes: 65536, maxFramesPerSecond: 20 },
    });
  });

  it('counts the reconnections, forgets since when on a drop, and notes a replay with a hole', () => {
    client.connect();
    sockets.latest.open();
    sockets.latest.receive(readyAt('nonsense', { connectionId: 'c1', limits: 'none' }));
    expect(client.stats()).toMatchObject({
      serverVersion: null,
      clockOffsetMs: null,
      limits: null,
    });

    sockets.latest.close(4000);
    expect(client.stats().connectedSince).toBeNull();

    client.reconnect();
    sockets.latest.open();
    sockets.latest.receive(readyAt('2026-11-28T12:00:00.000Z', { connectionId: 'c2' }));
    client.attach('s1', { onEvent: () => undefined, onGap: () => undefined, lastSeq: () => 1 });
    now += 5_000;
    sockets.latest.receive({
      v: 1,
      id: 'srv-att',
      kind: 'ack',
      type: 'session.attached',
      ts: '2026-11-28T12:00:05.000Z',
      payload: { sessionId: 's1', replayed: 0, oldestAvailableSeq: 900, gap: true },
    });

    expect(client.stats()).toMatchObject({ reconnections: 1, lastGapAt: now });
  });
});
