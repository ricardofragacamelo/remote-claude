import { describe, expect, it } from 'vitest';

import { FollowLogsUseCase } from '@application/diagnostics';
import type {
  LogBatch,
  LogFollowRequest,
  LogFollowResetReason,
  LogFollowSettings,
  LogFollowSink,
} from '@application/diagnostics';
import {
  LogCursorInvalidError,
  LogFollowLimitError,
  OperatorRequiredError,
} from '@domain/diagnostics';
import { LogBuffer, OPERATOR, SOMEBODY } from '../../../support/fakes/log-buffer';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

/** A frame's interval at four frames a second. */
const TICK_MS = 250;

class RecordingSink implements LogFollowSink {
  open = true;
  behindNow = false;
  ended = false;
  throws: Error | null = null;
  readonly batches: LogBatch[] = [];
  readonly resets: LogFollowResetReason[] = [];

  behind(): boolean {
    return this.behindNow;
  }

  appended(_followId: string, batch: LogBatch): void {
    if (this.throws !== null) {
      throw this.throws;
    }
    this.batches.push(batch);
  }

  reset(_followId: string, reason: LogFollowResetReason): void {
    this.resets.push(reason);
  }

  end(): void {
    this.ended = true;
  }

  /** The `msg` of every line received, in order. */
  get msgs(): string[] {
    return this.batches.flatMap((batch) => batch.entries.map((entry) => entry.msg));
  }
}

function setup(settings: Partial<LogFollowSettings> = {}, buffer: LogBuffer = new LogBuffer()) {
  const scheduler = new ManualScheduler();
  const failures: unknown[] = [];
  const follower = new FollowLogsUseCase(
    buffer.reading,
    scheduler,
    buffer.clock,
    new SequentialIds(),
    {
      maxPerConnection: 2,
      max: 3,
      linesPerFrame: 5,
      framesPerSecond: 4,
      scanPerLook: 1_000,
      ...settings,
    },
    { failed: (_followId, error) => failures.push(error) },
  );

  /** One look, a frame's interval after the last. */
  const tick = (): void => {
    buffer.clock.advance(TICK_MS);
    scheduler.fire();
  };

  const follow = (request: Partial<LogFollowRequest> = {}) => {
    const sink = new RecordingSink();
    const following = follower.follow({
      connectionId: 'c-1',
      userId: OPERATOR,
      filter: {},
      afterCursor: null,
      sink,
      ...request,
    });
    return { sink: (request.sink as RecordingSink | undefined) ?? sink, following };
  };

  return { buffer, scheduler, follower, tick, follow, failures };
}

describe('the live follow of the log — plan 18, B-13, B-36', () => {
  it('sends nothing before the ack, then everything after the cursor first — S-125', () => {
    const { buffer, follow } = setup();
    buffer.writeMany(2);
    const lastCursor = buffer.cursor(2);
    buffer.writeMany(2);

    const { sink, following } = follow({ afterCursor: lastCursor });
    buffer.write();

    expect(following.followId).toMatch(/^l_/);
    expect(sink.batches).toEqual([]);

    following.start();

    expect(sink.msgs).toEqual(['line 3', 'line 4', 'line 5']);
    expect(sink.batches[0]?.lastCursor).toBe(buffer.cursor(5));
    expect(sink.batches[0]?.gap).toBe(0);
  });

  it('with no cursor, sends only what is written from now on', () => {
    const { buffer, follow, tick } = setup();
    buffer.writeMany(3);

    const { sink, following } = follow();
    following.start();
    buffer.write({ msg: 'new' });
    tick();

    expect(sink.msgs).toEqual(['new']);
  });

  it('sends no frame without a new line, the next batch with one that matches, never one that does not — S-43', () => {
    const { buffer, follow, tick } = setup();
    const { sink, following } = follow({ filter: { level: 'warn' } });
    following.start();

    tick();
    expect(sink.batches).toEqual([]);

    buffer.write({ level: 'debug', msg: 'quiet' });
    tick();
    expect(sink.batches).toEqual([]);

    buffer.write({ level: 'error', msg: 'loud' });
    tick();
    expect(sink.msgs).toEqual(['loud']);
    expect(sink.batches[0]?.lastCursor).toBe(buffer.cursor(2));
  });

  it('holds each frame to its ceiling of lines and of frames a second, losing nothing still held — S-45', () => {
    const { buffer, follow, tick, scheduler } = setup();
    const { sink, following } = follow();
    following.start();
    buffer.writeMany(12);

    scheduler.fire();
    expect(sink.batches).toHaveLength(1);
    // The same instant again: the frame of this second already went.
    scheduler.fire();
    expect(sink.batches).toHaveLength(1);

    tick();
    tick();

    expect(sink.batches.map((batch) => batch.entries.length)).toEqual([5, 5, 2]);
    expect(sink.msgs).toEqual(
      Array.from({ length: 12 }, (_unused, index) => `line ${String(index + 1)}`),
    );
  });

  it('owes as a gap what left the buffer before it was sent — S-45', () => {
    const buffer = new LogBuffer({ maxBytes: 2_000, reserveBytes: 0 });
    const { follow, tick } = setup({ linesPerFrame: 500 }, buffer);
    const { sink, following } = follow();
    following.start();

    buffer.writeMany(40);
    tick();

    const held = buffer.store.stats().lines;
    expect(sink.batches).toHaveLength(1);
    expect(sink.batches[0]?.entries).toHaveLength(held);
    expect(sink.batches[0]?.gap).toBe(40 - held);
  });

  it('skips, and owes as a gap, what a connection that is not draining would only queue — S-129', () => {
    const { buffer, follow, tick } = setup();
    const { sink, following } = follow({ filter: { level: 'warn' } });
    following.start();

    sink.behindNow = true;
    buffer.writeMany(30, { level: 'warn' });
    buffer.writeMany(10, { level: 'debug' });
    tick();
    tick();
    expect(sink.batches).toEqual([]);

    sink.behindNow = false;
    buffer.write({ level: 'error', msg: 'after the burst' });
    tick();

    expect(sink.batches).toEqual([
      expect.objectContaining({ gap: 30, lastCursor: buffer.cursor(41) }),
    ]);
    expect(sink.msgs).toEqual(['after the burst']);
  });

  it('says a gap even when no line of the batch matches', () => {
    const buffer = new LogBuffer({ maxBytes: 600, reserveBytes: 0 });
    const { follow, tick } = setup({}, buffer);
    const { sink, following } = follow({ filter: { module: 'none' } });
    following.start();

    buffer.writeMany(30);
    tick();

    expect(sink.batches).toHaveLength(1);
    expect(sink.batches[0]?.entries).toEqual([]);
    expect(sink.batches[0]?.gap).toBeGreaterThan(0);
  });

  it('never sends a follow its own echo — R-02', () => {
    const { buffer, follow, tick } = setup();
    const { sink, following } = follow();
    following.start();

    buffer.write({ op: 'diag.logs.follow', msg: 'log lines sent' });
    buffer.write({ op: 'ws.outbound', type: 'diag.logs.appended', msg: 'ws frame sent' });
    buffer.write({ msg: 'real' });
    tick();

    expect(sink.msgs).toEqual(['real']);
  });

  it('walks at most a look’s worth of lines a look, and goes on from there', () => {
    const { buffer, follow, tick } = setup({ scanPerLook: 10 });
    const { sink, following } = follow({ filter: { module: 'rare' } });
    following.start();

    buffer.writeMany(25);
    buffer.write({ module: 'rare', msg: 'found' });
    tick();
    tick();
    expect(sink.batches).toEqual([]);

    tick();
    expect(sink.msgs).toEqual(['found']);
  });

  it('starts over from the oldest, after saying so, for a cursor of an earlier run — S-130', () => {
    const { buffer, follow } = setup();
    buffer.writeMany(2);

    const { sink, following } = follow({ afterCursor: 'e7.4120' });
    following.start();

    expect(sink.resets).toEqual(['restarted']);
    expect(sink.msgs).toEqual(['line 1', 'line 2']);
    expect(sink.ended).toBe(false);
  });

  it('resets and ends a follow of a buffer switched off — S-130', () => {
    const buffer = new LogBuffer({ maxBytes: 0 });
    const { follow, follower } = setup({}, buffer);

    const { sink, following } = follow();
    following.start();

    expect(sink.resets).toEqual(['disabled']);
    expect(sink.ended).toBe(true);
    expect(follower.subscriptions).toBe(0);
  });

  it.each(['nonsense', 'x.0'])('refuses the cursor %j before any ack', (afterCursor) => {
    const { follow } = setup();

    expect(() => follow({ afterCursor })).toThrow(LogCursorInvalidError);
  });

  it('refuses a cursor of this run that names a line never written', () => {
    const { buffer, follow } = setup();
    buffer.write();

    expect(() => follow({ afterCursor: buffer.cursor(2) })).toThrow(LogCursorInvalidError);
  });

  it('refuses whoever is not an operator, and nothing reaches them — S-126', () => {
    const { buffer, follow, follower } = setup();
    buffer.write();

    expect(() => follow({ userId: SOMEBODY })).toThrow(OperatorRequiredError);
    expect(follower.subscriptions).toBe(0);
  });

  it('refuses past the ceiling of the connection, then of the server, saying which — S-44', () => {
    const { follow } = setup();
    follow();
    follow();

    expect(() => follow()).toThrow(
      expect.objectContaining({
        code: 'DIAG_LOG_FOLLOW_LIMIT',
        params: { limit: 2, scope: 'connection' },
      }),
    );

    follow({ connectionId: 'c-2' });
    expect(() => follow({ connectionId: 'c-3' })).toThrow(LogFollowLimitError);
    expect(() => follow({ connectionId: 'c-3' })).toThrow(
      expect.objectContaining({ params: { limit: 3, scope: 'server' } }),
    );
  });

  it('unfollows once, and again is a no-op; a closed connection lets go of all its follows — S-128', () => {
    const { follow, follower, scheduler } = setup();
    const first = follow();
    const second = follow();
    first.following.start();
    second.following.start();

    expect(follower.unfollow('c-1', first.following.followId)).toBe(true);
    expect(follower.unfollow('c-1', first.following.followId)).toBe(false);
    expect(follower.unfollow('c-9', second.following.followId)).toBe(false);
    expect(first.sink.ended).toBe(true);

    expect(follower.release('c-1')).toBe(1);
    expect(follower.release('c-1')).toBe(0);
    expect(second.sink.ended).toBe(true);
    expect(follower.subscriptions).toBe(0);
    expect(scheduler.armed).toBe(0);

    // The places came back.
    follow({ connectionId: 'c-4' });
    follow({ connectionId: 'c-5' });
    follow({ connectionId: 'c-6' });
  });

  it('gives the same lines to a follow again from the same cursor — S-127', () => {
    const { buffer, follow } = setup();
    buffer.writeMany(4);

    const first = follow({ afterCursor: buffer.cursor(1) });
    first.following.start();
    const again = follow({ afterCursor: buffer.cursor(1) });
    again.following.start();

    expect(again.sink.msgs).toEqual(first.sink.msgs);
  });

  it('lets go of a follow whose socket went before the ack, or between two looks', () => {
    const { buffer, follow, follower, tick } = setup();
    const gone = follow();
    gone.sink.open = false;
    gone.following.start();
    expect(follower.subscriptions).toBe(0);

    const later = follow();
    later.following.start();
    later.sink.open = false;
    buffer.write();
    tick();
    expect(follower.subscriptions).toBe(0);
  });

  it('does not start a follow that was unfollowed before its ack', () => {
    const { buffer, follow, follower } = setup();
    buffer.write();
    const { sink, following } = follow({ afterCursor: buffer.cursor(1) });

    follower.unfollow('c-1', following.followId);
    following.start();

    expect(sink.batches).toEqual([]);
  });

  it('tells a failed look, and looks again at the next one', () => {
    const { buffer, follow, tick, failures } = setup();
    const { sink, following } = follow();
    following.start();

    sink.throws = new Error('sink broke');
    buffer.write();
    tick();
    expect(failures).toHaveLength(1);

    sink.throws = null;
    buffer.write();
    tick();
    expect(sink.msgs).toEqual(['line 1', 'line 2']);
  });
});
