import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Envelope } from '@remote-claude/contracts';

import {
  LOG_FOLLOW_MAX_BUFFERED_BYTES,
  SocketLogFollowSinks,
} from '@adapter/inbound/ws/diagnostics/socket-log-follow.sinks';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

const SOMEBODY = 'auth|somebody';

const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhdXRofDQyIn0.c2lnbmF0dXJlLXRhaWw';

const ENVIRONMENT = {
  RC_OPERATOR_SUBS: SUBJECT,
  LOG_LEVEL: 'info',
  RC_LOG_FOLLOW_MAX_PER_CONNECTION: '2',
  RC_LOG_FOLLOW_MAX: '3',
  // Small enough for the scripted load to push lines out of it before they are sent (S-45).
  RC_LOG_BUFFER_BYTES: String(4 * 1024 * 1024),
};

/** How far behind a socket may fall before its follow stops sending — the suite moves it (S-129). */
const drain = { threshold: LOG_FOLLOW_MAX_BUFFERED_BYTES };

/** One line of a follow, as it arrives. */
interface Entry {
  readonly msg: string;
  readonly cursor: string;
  readonly fields: Readonly<Record<string, unknown>>;
}

const entriesOf = (frame: Envelope): Entry[] => (frame.payload?.['entries'] ?? []) as Entry[];

/**
 * The live follow of the backend's log over the real gateway — plan 18, B-36: the socket, the
 * handshake, the ack, the batches and their `seq`, against the application's own logger.
 */
describe('diag.logs.* — plan 18, B-36', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let operator: string;
  let somebody: string;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder.overrideProvider(SocketLogFollowSinks).useFactory({
          inject: [ConnectionRegistry, FrameBuilder, SessionHub, LOGGER],
          factory: (
            registry: ConnectionRegistry,
            frames: FrameBuilder,
            hub: SessionHub,
            logger: Logger,
          ) =>
            new SocketLogFollowSinks({
              registry,
              frames,
              hub,
              logger,
              get maxBufferedBytes() {
                return drain.threshold;
              },
            }),
        }),
      writeTestAllowlist([SUBJECT, SOMEBODY]),
      ENVIRONMENT,
    );
    operator = await identity.accessToken({ subject: SUBJECT });
    somebody = await identity.accessToken({ subject: SOMEBODY });
  });

  afterEach(() => {
    drain.threshold = LOG_FOLLOW_MAX_BUFFERED_BYTES;
    for (const socket of open.splice(0)) {
      socket.close();
    }
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const logger = (app: TestApp = harness): Logger => app.app.get<Logger>(LOGGER);

  /** A socket past its handshake. */
  async function connected(token: string = operator, app: TestApp = harness): Promise<TestSocket> {
    const socket = await TestSocket.open(app.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token,
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await socket.next();
    return socket;
  }

  /** Frames until one matches — every frame read on the way, in order. */
  async function until(
    socket: TestSocket,
    matches: (frame: Envelope) => boolean,
    limit = 200,
  ): Promise<Envelope[]> {
    const seen: Envelope[] = [];
    for (let taken = 0; taken < limit; taken += 1) {
      const frame = await socket.next();
      seen.push(frame);
      if (matches(frame)) {
        return seen;
      }
    }
    throw new Error('the frame never came');
  }

  /** Sends a command, and answers every frame up to its ack — or its refusal — included. */
  async function command(
    socket: TestSocket,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<Envelope[]> {
    const frame = commandFrame(type, payload);
    socket.send(frame);
    return until(socket, (each) => each.correlationId === frame['id']);
  }

  /** Follows the log; the ack (or the refusal) is the last frame. */
  async function follow(
    socket: TestSocket,
    payload: Record<string, unknown> = {},
  ): Promise<Envelope> {
    return (await command(socket, 'diag.logs.follow', payload)).at(-1) as Envelope;
  }

  /** The next frame of a follow. */
  async function nextOf(socket: TestSocket, followId: string): Promise<Envelope> {
    return (await until(socket, (frame) => frame.payload?.['followId'] === followId)).at(
      -1,
    ) as Envelope;
  }

  /**
   * A round trip of the session channel, as a barrier: every frame the server sent before the pong
   * has arrived by the time it does.
   */
  async function roundTrip(socket: TestSocket, limit = 100_000): Promise<Envelope[]> {
    const frame = commandFrame('diag.ping', { nonce: `n-${String(Date.now())}` });
    socket.send(frame);
    return until(
      socket,
      (each) =>
        each.type === 'diag.pong' &&
        each.payload?.['nonce'] === (frame['payload'] as { nonce: string }).nonce,
      limit,
    );
  }

  it('acks before any line, then sends everything after the page’s cursor first — S-125', async () => {
    logger().info({ op: 'ws.first' }, 'before the page');
    const page = await request(harness.app.getHttpServer())
      .get('/diagnostics/logs?op=ws.first')
      .set({ authorization: `Bearer ${operator}` });
    logger().info({ op: 'ws.first' }, `between the page and the follow, Bearer ${JWT}`);
    logger().info({ op: 'ws.first' }, 'still between');
    const socket = await connected();

    const frames = await command(socket, 'diag.logs.follow', {
      filter: { op: 'ws.first' },
      afterCursor: page.body.lastCursor as string,
    });
    const ack = frames.at(-1) as Envelope;
    const followId = ack.payload?.['followId'] as string;
    const first = await nextOf(socket, followId);

    expect(ack.type).toBe('diag.logs.following');
    expect(frames.some((frame) => frame.type === 'diag.logs.appended')).toBe(false);
    expect(first.type).toBe('diag.logs.appended');
    expect(first.seq).toBe(1);
    expect(first).not.toHaveProperty('sessionId');
    expect(entriesOf(first).map((entry) => entry.msg)).toEqual([
      'between the page and the follow, Bearer [REDACTED]',
      'still between',
    ]);
    expect(JSON.stringify(first)).not.toContain(JWT);
  });

  it('refuses whoever is not an operator before any ack, and sends them no line — S-126', async () => {
    const socket = await connected(somebody);

    const refusal = await follow(socket, {});
    logger().info({ op: 'ws.refused' }, 'not for them');
    const barrier = await roundTrip(socket);

    expect(refusal.type).toBe('error');
    expect(refusal.payload).toMatchObject({
      code: 'FORBIDDEN',
      messageKey: 'diagnostics.error.operatorRequired',
      httpEquivalent: 403,
    });
    expect(barrier.some((frame) => frame.type.startsWith('diag.logs.'))).toBe(false);
  });

  it.each([
    ['a filter with an unknown level', { filter: { level: 'loud' } }, 'common.error.invalidInput'],
    [
      'a search above 200 characters',
      { filter: { q: 'x'.repeat(201) } },
      'common.error.invalidInput',
    ],
    [
      'a period out of order',
      { filter: { from: '2026-11-28T10:00:00Z', to: '2026-11-28T09:00:00Z' } },
      'common.error.invalidInput',
    ],
    [
      'a cursor that does not decode',
      { afterCursor: 'nonsense' },
      'diagnostics.error.invalidCursor',
    ],
  ])('refuses %s before any ack', async (_case, payload, messageKey) => {
    const socket = await connected();

    const refusal = await follow(socket, payload);

    expect(refusal.type).toBe('error');
    expect(refusal.payload).toMatchObject({ code: 'INVALID_INPUT', messageKey });
  });

  it('sends no frame without a matching line, and the next batch with one — S-43', async () => {
    const socket = await connected();
    const ack = await follow(socket, { filter: { op: 'ws.quiet', level: 'warn' } });
    const followId = ack.payload?.['followId'] as string;

    logger().info({ op: 'ws.quiet' }, 'below the filter');
    await new Promise((resolve) => setTimeout(resolve, 600));
    const quiet = await roundTrip(socket);
    logger().warn({ op: 'ws.quiet' }, 'at the filter');
    const batch = await nextOf(socket, followId);

    expect(quiet.some((frame) => frame.type === 'diag.logs.appended')).toBe(false);
    expect(entriesOf(batch).map((entry) => entry.msg)).toEqual(['at the filter']);
  });

  it('numbers its frames from 1, contiguously, and a reconnect from the last cursor neither repeats nor skips — S-127', async () => {
    const first = await connected();
    const ack = await follow(first, { filter: { op: 'ws.seq' } });
    const followId = ack.payload?.['followId'] as string;
    const seen: Envelope[] = [];

    for (let n = 1; n <= 3; n += 1) {
      logger().info({ op: 'ws.seq' }, `before ${String(n)}`);
      seen.push(await nextOf(first, followId));
    }
    first.close();
    logger().info({ op: 'ws.seq' }, 'while away 1');
    logger().info({ op: 'ws.seq' }, 'while away 2');

    const second = await connected();
    const again = await follow(second, {
      filter: { op: 'ws.seq' },
      afterCursor: seen.at(-1)?.payload?.['lastCursor'] as string,
    });
    const resumed = await nextOf(second, again.payload?.['followId'] as string);

    expect(seen.map((frame) => frame.seq)).toEqual([1, 2, 3]);
    expect(seen.flatMap(entriesOf).map((entry) => entry.msg)).toEqual([
      'before 1',
      'before 2',
      'before 3',
    ]);
    expect(resumed.seq).toBe(1);
    expect(entriesOf(resumed).map((entry) => entry.msg)).toEqual(['while away 1', 'while away 2']);
  });

  it('refuses past the ceiling of the connection, then of the server — S-44', async () => {
    const one = await connected();
    await follow(one);
    await follow(one);
    const third = await follow(one);
    const two = await connected();
    await follow(two);
    const fourth = await follow(two);

    expect(third.payload).toMatchObject({
      code: 'DIAG_LOG_FOLLOW_LIMIT',
      httpEquivalent: 429,
      messageKey: 'diagnostics.error.followLimit',
      params: { limit: 2, scope: 'connection' },
    });
    expect(fourth.payload).toMatchObject({
      code: 'DIAG_LOG_FOLLOW_LIMIT',
      params: { limit: 3, scope: 'server' },
    });
  });

  it('unfollows idempotently, and a closed socket gives its places back — S-128', async () => {
    const one = await connected();
    const ack = await follow(one);
    const followId = ack.payload?.['followId'] as string;

    const unfollowed = (await command(one, 'diag.logs.unfollow', { followId })).at(-1);
    const again = (await command(one, 'diag.logs.unfollow', { followId })).at(-1);
    await follow(one);
    await follow(one);
    one.close();
    await one.closed();

    const two = await connected();
    const afterClose = [await follow(two), await follow(two)];
    const three = await connected();
    const third = await follow(three);

    expect(unfollowed?.type).toBe('command.accepted');
    expect(again?.type).toBe('command.accepted');
    expect(afterClose.map((frame) => frame.type)).toEqual([
      'diag.logs.following',
      'diag.logs.following',
    ]);
    expect(third.type).toBe('diag.logs.following');
  });

  it('stops sending to a socket that does not drain, owes a gap, and the session frames keep going — S-129', async () => {
    const socket = await connected();
    const ack = await follow(socket, { filter: { op: 'ws.burst' } });
    const followId = ack.payload?.['followId'] as string;

    drain.threshold = -1;
    for (let n = 0; n < 2_000; n += 1) logger().info({ op: 'ws.burst' }, 'burst');
    await new Promise((resolve) => setTimeout(resolve, 600));
    const started = Date.now();
    const during = await roundTrip(socket);
    const roundTripMs = Date.now() - started;

    drain.threshold = LOG_FOLLOW_MAX_BUFFERED_BYTES;
    logger().info({ op: 'ws.burst' }, 'after the burst');
    const caughtUp = await nextOf(socket, followId);

    expect(during.some((frame) => frame.type === 'diag.logs.appended')).toBe(false);
    // A socket the logs stuck would not answer at all; 5 s leaves room for the load of the full
    // coverage run, where 2 s did not (plan 33 F2, cycle 10).
    expect(roundTripMs).toBeLessThan(5_000);
    expect(caughtUp.payload?.['gap']).toBe(2_000);
    expect(entriesOf(caughtUp).map((entry) => entry.msg)).toEqual(['after the burst']);
  });

  it('starts over from the oldest line, after saying so, for a cursor of an earlier run — S-130', async () => {
    const socket = await connected();
    const ack = await follow(socket, { filter: { op: 'boot.never' }, afterCursor: 'e7.4120' });
    const followId = ack.payload?.['followId'] as string;

    const reset = await nextOf(socket, followId);
    logger().info({ op: 'boot.never' }, 'goes on');
    const next = await nextOf(socket, followId);

    expect(reset).toMatchObject({
      type: 'diag.logs.reset',
      seq: 1,
      payload: { followId, reason: 'restarted' },
    });
    expect(next.seq).toBe(2);
    expect(entriesOf(next).map((entry) => entry.msg)).toEqual(['goes on']);
  });

  it('resets and ends a follow of a buffer switched off — S-130', async () => {
    const off = await startTestApp(
      database.url,
      identity,
      (builder) => builder,
      writeTestAllowlist([SUBJECT]),
      { ...ENVIRONMENT, RC_LOG_BUFFER_BYTES: '0' },
    );

    try {
      const socket = await connected(operator, off);
      const ack = await follow(socket);
      const reset = await nextOf(socket, ack.payload?.['followId'] as string);
      logger(off).info('not kept');
      const barrier = await roundTrip(socket);

      expect(ack.type).toBe('diag.logs.following');
      expect(reset).toMatchObject({ type: 'diag.logs.reset', payload: { reason: 'disabled' } });
      expect(barrier.some((frame) => frame.type.startsWith('diag.logs.'))).toBe(false);
    } finally {
      await off.close();
    }
  });

  it('keeps up with ten thousand lines a second for ten seconds, within its ceilings — S-45', async () => {
    const socket = await connected();
    const ack = await follow(socket, { filter: { op: 'load.tick' } });
    const followId = ack.payload?.['followId'] as string;
    const LINES_PER_TICK = 100;
    let written = 0;
    let midLoadSentAt = 0;

    await new Promise<void>((resolve) => {
      const writer = setInterval(() => {
        for (let n = 0; n < LINES_PER_TICK; n += 1) {
          written += 1;
          logger().info({ op: 'load.tick', n: written }, 'tick');
        }
        if (written === 50_000) {
          // A frame of the session channel in the middle of the burst (R-08).
          midLoadSentAt = Date.now();
          socket.send(commandFrame('diag.ping', { nonce: 'mid-load' }));
        }
        if (written >= 100_000) {
          clearInterval(writer);
          resolve();
        }
      }, 10);
    });
    const received = await roundTrip(socket);
    const unfollow = commandFrame('diag.logs.unfollow', { followId });
    socket.send(unfollow);
    received.push(
      ...(await until(socket, (frame) => frame.correlationId === unfollow['id'], 100_000)),
    );
    const frames = received.filter(
      (frame) => frame.type === 'diag.logs.appended' && frame.payload?.['followId'] === followId,
    );

    expect(frames.length).toBeGreaterThan(10);
    expectWithinCeilings(frames);
    expectNothingLostUnsaid(frames);
    const midLoadPong = received.find(
      (frame) => frame.type === 'diag.pong' && frame.payload?.['nonce'] === 'mid-load',
    );
    // A session channel the burst starved would not answer at all; 5 s leaves room for the load of
    // the full run, where 2 s did not (plan 33 F5, cycle 25).
    expect(Date.parse(midLoadPong?.ts ?? '') - midLoadSentAt).toBeLessThan(5_000);
  }, 90_000);
});

/** Every frame of a follow within its ceilings: numbered from 1, ≤ 500 lines, ≤ 4 a second (S-45). */
function expectWithinCeilings(frames: readonly Envelope[]): void {
  const arrivals = frames.map((frame) => Date.parse(frame.ts));

  expect(frames.map((frame) => frame.seq)).toEqual(frames.map((_frame, index) => index + 1));
  expect(Math.max(...frames.map((frame) => entriesOf(frame).length))).toBeLessThanOrEqual(500);
  // Five frames always span a second at four a second, give or take the clock.
  const spans = arrivals.slice(5).map((arrival, index) => arrival - (arrivals[index] ?? 0));
  expect(Math.min(...spans)).toBeGreaterThanOrEqual(950);
}

/**
 * The lines of a follow in order, never twice, and every hole in their numbers behind a frame that
 * says a gap — what was not sent was owed, never lost in silence (S-45).
 */
function expectNothingLostUnsaid(frames: readonly Envelope[]): void {
  const numberOf = (entry: Entry | undefined, fallback: number): number =>
    entry === undefined ? fallback : Number(entry.fields['n']);
  const numbers = frames.flatMap(entriesOf).map((entry) => numberOf(entry, 0));
  let previous = 0;

  expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  expect(new Set(numbers).size).toBe(numbers.length);
  for (const frame of frames) {
    const holeBefore = numberOf(entriesOf(frame)[0], previous + 1) > previous + 1;
    expect(holeBefore && frame.payload?.['gap'] === undefined).toBe(false);
    previous = numberOf(entriesOf(frame).at(-1), previous);
  }
  expect(frames.some((frame) => frame.payload?.['gap'] !== undefined)).toBe(true);
}
