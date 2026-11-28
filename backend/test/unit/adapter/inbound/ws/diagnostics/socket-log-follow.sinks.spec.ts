import { beforeEach, describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { SocketLogFollowSinks } from '@adapter/inbound/ws/diagnostics/socket-log-follow.sinks';
import type { SocketLogFollowSink } from '@adapter/inbound/ws/diagnostics/socket-log-follow.sinks';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import type { Sendable } from '@infra/websocket/connection-registry';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../../support/fakes/sequential-ids';

/** A socket that keeps what it was sent, and says how much it holds unsent. */
function socket(): Sendable & { sent: Envelope[]; bufferedAmount: number } {
  const sent: Envelope[] = [];
  return {
    sent,
    bufferedAmount: 0,
    send: (data: string) => sent.push(JSON.parse(data) as Envelope),
    close: () => undefined,
  };
}

const ENTRY = {
  cursor: 'e1.1',
  time: '2026-11-28T10:00:00.000Z',
  level: 'info' as const,
  service: 'backend',
  msg: 'a line of the log',
  fields: {},
  redacted: 0,
  truncated: false,
  unparsed: false,
};

describe('SocketLogFollowSink — the stream of one follow of the log — plan 18, B-36', () => {
  let registry: ConnectionRegistry;
  let log: RecordingLogger;
  let wire: ReturnType<typeof socket>;
  let sink: SocketLogFollowSink;

  beforeEach(() => {
    registry = new ConnectionRegistry();
    log = new RecordingLogger();
    wire = socket();
    registry.register('c1', wire);
    const frames = new FrameBuilder(new FixedClock(new Date(0)), new SequentialIds());

    sink = new SocketLogFollowSinks({
      registry,
      frames,
      hub: new SessionHub(registry, new EventBuffer(), frames, log.logger),
      logger: log.logger,
      maxBufferedBytes: 100,
    }).open('c1');
  });

  it('numbers the batches of the follow from 1, with no session, and a gap only when there is one', () => {
    sink.appended('l_1', { entries: [ENTRY], lastCursor: 'e1.1', gap: 0 });
    sink.appended('l_1', { entries: [], lastCursor: 'e1.9', gap: 8 });

    expect(wire.sent.map((frame) => [frame.type, frame.seq])).toEqual([
      ['diag.logs.appended', 1],
      ['diag.logs.appended', 2],
    ]);
    expect(wire.sent[0]?.payload).toEqual({
      followId: 'l_1',
      entries: [ENTRY],
      lastCursor: 'e1.1',
    });
    expect(wire.sent[1]?.payload).toEqual({
      followId: 'l_1',
      entries: [],
      lastCursor: 'e1.9',
      gap: 8,
    });
    expect(wire.sent[0]).not.toHaveProperty('sessionId');
  });

  it('logs the follow, the count and the gap — never a line, not even in the frame’s own log — R-02', () => {
    sink.appended('l_1', { entries: [ENTRY, ENTRY], lastCursor: 'e1.2', gap: 3 });

    expect(log.withOp('diag.logs.follow')[0]).toMatchObject({
      followId: 'l_1',
      lines: 2,
      gap: 3,
      seq: 1,
    });
    expect(log.withOp('ws.outbound')[0]?.['payload']).toMatchObject({ entries: 2 });
    expect(JSON.stringify(log.lines)).not.toContain('a line of the log');
  });

  it('resets with the next seq, and sends nothing once ended', () => {
    sink.appended('l_1', { entries: [ENTRY], lastCursor: 'e1.1', gap: 0 });
    sink.reset('l_1', 'restarted');
    sink.end();
    sink.appended('l_1', { entries: [ENTRY], lastCursor: 'e1.2', gap: 0 });

    expect(wire.sent.map((frame) => [frame.type, frame.seq, frame.payload?.['reason']])).toEqual([
      ['diag.logs.appended', 1, undefined],
      ['diag.logs.reset', 2, 'restarted'],
    ]);
    // What was not sent is not logged as sent.
    expect(log.withOp('diag.logs.follow').at(-1)).toMatchObject({
      reason: 'restarted',
      level: 'info',
    });
    expect(log.withOp('diag.logs.follow')).toHaveLength(2);
  });

  it('is behind while its socket holds more than the bound, and not once it drains — R-08', () => {
    expect(sink.behind()).toBe(false);
    wire.bufferedAmount = 101;
    expect(sink.behind()).toBe(true);
    wire.bufferedAmount = 100;
    expect(sink.behind()).toBe(false);
  });

  it('is open while its connection is, and never behind once it is gone', () => {
    wire.bufferedAmount = 1_000;
    registry.remove('c1');

    expect(sink.open).toBe(false);
    expect(sink.behind()).toBe(false);
    expect(sink.bufferedBytes).toBe(0);
  });

  it('reads a socket that does not say how much it holds as holding nothing', () => {
    const silent: Sendable = { send: () => undefined, close: () => undefined };
    registry.register('c2', silent);
    const frames = new FrameBuilder(new FixedClock(new Date(0)), new SequentialIds());
    const other = new SocketLogFollowSinks({
      registry,
      frames,
      hub: new SessionHub(registry, new EventBuffer(), frames, log.logger),
      logger: log.logger,
      maxBufferedBytes: 0,
    }).open('c2');

    expect(other.behind()).toBe(false);
  });
});
