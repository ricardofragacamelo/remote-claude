import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { FollowAuditUseCase, InMemoryAuditFeed } from '@application/audit';
import {
  AuditFollowHandler,
  SocketAuditFollowSink,
} from '@adapter/inbound/ws/audit/audit-follow.gateway-handler';
import type { WsCommandContext } from '@adapter/inbound/ws/ws-command';
import { UserId } from '@domain/auth';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import type { Sendable } from '@infra/websocket/connection-registry';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../../support/fakes/sequential-ids';

/** A socket that keeps what it was sent. */
function socket(): Sendable & { sent: Envelope[] } {
  const sent: Envelope[] = [];
  return {
    sent,
    send: (data: string) => sent.push(JSON.parse(data) as Envelope),
    close: () => undefined,
  };
}

function transport() {
  const registry = new ConnectionRegistry();
  const log = new RecordingLogger();
  const wire = socket();
  registry.register('c1', wire);
  const frames = new FrameBuilder(new FixedClock(new Date(0)), new SequentialIds());
  const hub = new SessionHub(registry, new EventBuffer(), frames, log.logger);
  return { wire, log, transport: { registry, frames, hub, logger: log.logger } };
}

/** The stream of one follow of the trail — plan 14, B-24. */
describe('SocketAuditFollowSink', () => {
  it('a reset is the last frame of the follow: nothing is sent after it — S-161', () => {
    const { wire, log, transport: t } = transport();
    const sink = new SocketAuditFollowSink('c1', t);

    sink.appended('f1', [{ source: 'entries', seq: 3, change: 'new' }], 'a.3.0');
    sink.reset('f1', 'gap');
    sink.appended('f1', [{ source: 'entries', seq: 4, change: 'new' }], 'a.4.0');

    expect(wire.sent.map((frame) => [frame.type, frame.seq])).toEqual([
      ['audit.appended', 1],
      ['audit.reset', 2],
    ]);
    expect(log.lines.map((line) => line.msg)).toContain('trail follow reset');
  });
});

describe('audit.follow', () => {
  it('a follow whose reading again fails says so in the log, and the socket stays', async () => {
    const { log, transport: t } = transport();
    const follower = new FollowAuditUseCase(
      {
        head: () => Promise.resolve({ entries: 1, events: 1 }),
        noticesSince: () => Promise.reject(new Error('the database is gone')),
      },
      new InMemoryAuditFeed(),
      new SequentialIds(),
    );
    const context = {
      connectionId: 'c1',
      userId: UserId.create('auth|owner'),
      frame: {
        v: 1,
        id: 'f1',
        kind: 'command',
        type: 'audit.follow',
        ts: '',
        payload: { after: 'a.1.1' },
      } as Envelope,
    } as unknown as WsCommandContext;

    const outcome = await new AuditFollowHandler(follower, t).handle(context);
    outcome.publish?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(log.lines).toContainEqual(
      expect.objectContaining({
        level: 'error',
        msg: 'the trail could not be read again for a follow',
      }),
    );
  });
});
