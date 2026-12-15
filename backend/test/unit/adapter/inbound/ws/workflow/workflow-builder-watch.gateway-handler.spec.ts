import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import {
  BUILDER_WATCHES_PER_CONNECTION,
  BuilderWatchHub,
  WorkflowBuilderWatchHandler,
  builderUnwatchHandler,
} from '@adapter/inbound/ws/workflow/workflow-builder-watch.gateway-handler';
import type { WsCommandContext } from '@adapter/inbound/ws/ws-command';
import type { Conversation } from '@application/workflow';
import { UserId } from '@domain/auth';
import { WorkflowBuilderNotFoundError } from '@domain/workflow';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import type { Sendable } from '@infra/websocket/connection-registry';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { RateLimitedError } from '@shared/errors/rate-limited.error';
import { FixedClock } from '../../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../../support/fakes/sequential-ids';

const OWNER = 'auth|owner';

function socket(): Sendable & { sent: Envelope[] } {
  const sent: Envelope[] = [];
  return {
    sent,
    send: (data: string) => sent.push(JSON.parse(data) as Envelope),
    close: () => undefined,
  };
}

function conversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 'c-1',
    userId: OWNER,
    workflowId: 'w-1',
    workflowName: 'Review',
    sessionId: 's-1',
    workspace: '/srv/app',
    model: null,
    locale: 'en',
    state: 'thinking',
    round: 0,
    endedReason: null,
    turns: [
      {
        id: 't-1',
        prompt: 'a secret request',
        at: new Date(0),
        status: 'pending',
        reply: null,
        proposal: null,
        failure: null,
        sent: 1,
      },
    ],
    contextSent: true,
    lastText: 'format: remote-claude/workflow@1',
    ...overrides,
  };
}

function hub() {
  const registry = new ConnectionRegistry();
  const log = new RecordingLogger();
  const one = socket();
  const two = socket();
  registry.register('c1', one);
  registry.register('c2', two);
  const frames = new FrameBuilder(new FixedClock(new Date(0)), new SequentialIds());
  const sessions = new SessionHub(registry, new EventBuffer(), frames, log.logger);
  return {
    hub: new BuilderWatchHub(log.logger, registry, frames, sessions),
    registry,
    one,
    two,
    log,
  };
}

const context = (payload: Record<string, unknown>, type: string, connectionId = 'c1') =>
  ({
    connectionId,
    userId: UserId.create(OWNER),
    frame: { v: 1, id: 'f1', kind: 'command', type, ts: '', payload } as Envelope,
  }) as unknown as WsCommandContext;

describe('the watches of the assistant — plan 39, B-07', () => {
  it('sends each watch of a conversation its moves, on the connection’s seq, and no one else — S-32, S-33', () => {
    const { hub: h, one, two } = hub();
    const first = h.watch('c1', 'c-1');
    const second = h.watch('c2', 'c-1');
    h.watch('c2', 'c-other');

    h.changed({ conversation: conversation() });
    h.changed({ conversation: conversation({ state: 'ready' }) });

    expect(one.sent.map((frame) => frame.payload?.['watchId'])).toEqual([first, first]);
    expect(two.sent.map((frame) => frame.payload?.['watchId'])).toEqual([second, second]);
    expect(one.sent.map((frame) => frame.seq)).toEqual([1, 2]);
    expect(one.sent[1]).toMatchObject({
      kind: 'event',
      type: 'workflowBuilder.changed',
      payload: { conversation: { id: 'c-1', state: 'ready', turns: [{ sent: 1 }] } },
    });
  });

  it('stops at the unwatch, leaves another connection’s watch alone, and lets go of a gone one — S-34, S-35', () => {
    const { hub: h, registry, one, two } = hub();
    const mine = h.watch('c1', 'c-1');
    const theirs = h.watch('c2', 'c-1');

    expect(h.unwatch('c1', theirs)).toBe(false);
    expect(h.unwatch('c1', mine)).toBe(true);
    expect(h.unwatch('c1', mine)).toBe(false);
    h.changed({ conversation: conversation() });
    expect(one.sent).toEqual([]);
    expect(two.sent).toHaveLength(1);

    registry.remove('c2');
    h.changed({ conversation: conversation() });
    expect(h.release('c2')).toBe(1);
    expect(h.release('c2')).toBe(0);
    expect(h.countOf('c2')).toBe(0);
  });

  it('keeps the stream of a connection while it still watches, and releases only its own — S-35', () => {
    const { hub: h, one, two } = hub();
    const first = h.watch('c1', 'c-1');
    h.watch('c1', 'c-1');
    h.watch('c2', 'c-1');

    expect(h.unwatch('c1', first)).toBe(true);
    h.changed({ conversation: conversation() });
    expect(one.sent).toHaveLength(1);
    expect(h.release('c1')).toBe(1);
    expect(h.countOf('c2')).toBe(1);
    h.changed({ conversation: conversation() });
    expect(two.sent).toHaveLength(2);
  });

  it('logs each move sent with the state and the round, never the request nor the text — S-38', () => {
    const { hub: h, log } = hub();
    h.watch('c1', 'c-1');
    h.changed({ conversation: conversation({ state: 'fixing', round: 2 }) });

    const lines = log.withOp('workflowBuilder.watch');
    expect(lines).toEqual([
      expect.objectContaining({ conversation: 'c-1', state: 'fixing', round: 2, seq: 1 }),
    ]);
    expect(JSON.stringify(lines)).not.toContain('a secret request');
    expect(JSON.stringify(lines)).not.toContain('workflow@1');
  });
});

describe('workflowBuilder.watch and workflowBuilder.unwatch — plan 39, B-07', () => {
  const reader = (found: Conversation | null) => ({
    read: (id: string) => {
      if (found === null) {
        throw new WorkflowBuilderNotFoundError(id);
      }
      return found;
    },
  });

  it('acknowledges with the conversation as it is, and replays nothing — S-30', async () => {
    const { hub: h, one, log } = hub();
    const handler = new WorkflowBuilderWatchHandler({
      hub: h,
      builder: reader(conversation()),
      logger: log.logger,
    });
    const outcome = await handler.handle(
      context({ conversationId: 'c-1' }, 'workflowBuilder.watch'),
    );
    outcome.publish();

    expect(outcome.ack).toMatchObject({
      type: 'workflowBuilder.watching',
      payload: { watchId: expect.any(String), conversation: { id: 'c-1', state: 'thinking' } },
    });
    expect(outcome.then).toEqual([]);
    expect(one.sent).toEqual([]);
    expect(h.countOf('c1')).toBe(1);
  });

  it('refuses a conversation it cannot find, watching nothing — S-31', async () => {
    const { hub: h, log } = hub();
    const handler = new WorkflowBuilderWatchHandler({
      hub: h,
      builder: reader(null),
      logger: log.logger,
    });

    expect(() =>
      handler.handle(context({ conversationId: 'c-9' }, 'workflowBuilder.watch')),
    ).toThrow(WorkflowBuilderNotFoundError);
    expect(h.countOf('c1')).toBe(0);
  });

  it('holds no more than its share of watches on one connection', async () => {
    const { hub: h, log } = hub();
    const handler = new WorkflowBuilderWatchHandler({
      hub: h,
      builder: reader(conversation()),
      logger: log.logger,
    });
    for (let index = 0; index < BUILDER_WATCHES_PER_CONNECTION; index += 1) {
      await handler.handle(context({ conversationId: 'c-1' }, 'workflowBuilder.watch'));
    }
    expect(() =>
      handler.handle(context({ conversationId: 'c-1' }, 'workflowBuilder.watch')),
    ).toThrow(RateLimitedError);
  });

  it('acknowledges an unwatch twice, the watch gone at the first — S-34', async () => {
    const { hub: h, log } = hub();
    const watchId = h.watch('c1', 'c-1');
    const unwatch = builderUnwatchHandler(h, log.logger);

    await unwatch.handle(context({ watchId }, 'workflowBuilder.unwatch'));
    await unwatch.handle(context({ watchId }, 'workflowBuilder.unwatch'));

    expect(h.countOf('c1')).toBe(0);
    expect(log.withOp('workflowBuilder.watch').map((line) => line['known'])).toEqual([true, false]);
  });
});
