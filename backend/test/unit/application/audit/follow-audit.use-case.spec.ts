import { describe, expect, it } from 'vitest';

import { AUDIT_FOLLOW_REPLAY, FollowAuditUseCase, InMemoryAuditFeed } from '@application/audit';
import type { AuditFollowSink, AuditNotice } from '@application/audit';
import { UserId } from '@domain/auth';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const owner = UserId.create('auth|owner');
const stranger = UserId.create('auth|stranger');

class Sink implements AuditFollowSink {
  readonly frames: { notices: readonly AuditNotice[]; head: string }[] = [];
  resets = 0;
  appended(_followId: string, notices: readonly AuditNotice[], head: string): void {
    this.frames.push({ notices, head });
  }
  reset(): void {
    this.resets += 1;
  }
}

function setUp(missed: AuditNotice[] = []) {
  const feed = new InMemoryAuditFeed();
  const follower = new FollowAuditUseCase(
    {
      head: () => Promise.resolve({ entries: 10, events: 3 }),
      noticesSince: () => Promise.resolve(missed),
    },
    feed,
    new SequentialIds(),
  );
  return { feed, follower };
}

const entry = (seq: number, change: 'new' | 'updated' = 'new'): AuditNotice => ({
  source: 'entries',
  seq,
  change,
});

/** The live trail — plan 14, B-24, D-12. */
describe('FollowAuditUseCase', () => {
  it('follows from now on, and tells only the caller`s own lines — S-160', async () => {
    const { feed, follower } = setUp();
    const sink = new Sink();
    const following = await follower.follow({
      connectionId: 'c1',
      userId: owner,
      after: null,
      sink,
    });
    await following.start();

    feed.publish(owner, entry(11));
    feed.publish(stranger, entry(12));

    expect(following.head).toBe('a.10.3');
    expect(sink.frames).toEqual([{ notices: [entry(11)], head: 'a.11.3' }]);
  });

  it('sends again what was written after the head, then live, nothing twice — S-161', async () => {
    const { feed, follower } = setUp([entry(6), entry(7, 'updated')]);
    const sink = new Sink();
    const following = await follower.follow({
      connectionId: 'c1',
      userId: owner,
      after: { entries: 5, events: 3 },
      sink,
    });

    // A line written between the follow and its start waits, and the replay already has it.
    feed.publish(owner, entry(7, 'updated'));
    feed.publish(owner, entry(8));
    await following.start();
    feed.publish(owner, entry(8));
    feed.publish(owner, { source: 'events', seq: 4, change: 'new' });

    expect(sink.frames.flatMap((frame) => frame.notices)).toEqual([
      entry(6),
      entry(7, 'updated'),
      entry(8),
      { source: 'events', seq: 4, change: 'new' },
    ]);
    expect(sink.frames.at(-1)?.head).toBe('a.8.4');
  });

  it('more than it sends again is a reset, and the follow ends — S-161', async () => {
    const missed = Array.from({ length: AUDIT_FOLLOW_REPLAY + 1 }, (_, index) => entry(index + 6));
    const { feed, follower } = setUp(missed);
    const sink = new Sink();
    const following = await follower.follow({
      connectionId: 'c1',
      userId: owner,
      after: { entries: 5, events: 0 },
      sink,
    });

    await following.start();
    feed.publish(owner, entry(9_999));

    expect(sink.resets).toBe(1);
    expect(sink.frames).toEqual([]);
    expect(follower.count).toBe(0);
  });

  it('unfollows only its own, and a connection that goes takes its follows — idempotent', async () => {
    const { follower } = setUp();
    const a = await follower.follow({
      connectionId: 'c1',
      userId: owner,
      after: null,
      sink: new Sink(),
    });
    await follower.follow({ connectionId: 'c1', userId: owner, after: null, sink: new Sink() });
    await follower.follow({ connectionId: 'c2', userId: owner, after: null, sink: new Sink() });

    expect(follower.followedBy('c1')).toBe(2);
    expect(follower.unfollow('c2', a.followId)).toBe(false);
    expect(follower.unfollow('c1', a.followId)).toBe(true);
    expect(follower.unfollow('c1', a.followId)).toBe(false);
    expect(follower.release('c1')).toBe(1);
    expect(follower.count).toBe(1);
  });
});
