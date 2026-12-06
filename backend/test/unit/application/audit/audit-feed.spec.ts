import { describe, expect, it } from 'vitest';

import {
  InMemoryAuditFeed,
  RecordAuditEventUseCase,
  RecordToolInvocationUseCase,
  RecordToolOutcomeUseCase,
  SILENT_FEED,
} from '@application/audit';
import type { AuditNotice, AuditRepository } from '@application/audit';
import { NO_LINK } from '@domain/audit';
import type { AuditDecision } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { RecordingAuditEvents } from '../../../support/fakes/recording-audit-events';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const owner = UserId.create('auth|owner');
const sessionId = SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ');
const at = new Date('2026-12-05T10:00:00.000Z');

/** A feed that keeps what it was told, in order. */
function listening(): { feed: InMemoryAuditFeed; heard: [string, AuditNotice][] } {
  const feed = new InMemoryAuditFeed();
  const heard: [string, AuditNotice][] = [];
  feed.subscribe((userId, notice) => heard.push([userId.value, notice]));
  return { feed, heard };
}

/** A trail that answers each append with the next `seq`, or with `null` — a redelivery absorbed. */
function trailAnswering(...answers: (number | null)[]): AuditRepository {
  return { append: () => Promise.resolve(answers.shift() ?? null) };
}

const invocation = (decision: AuditDecision) => ({
  userId: owner,
  sessionId,
  toolUseId: 'tu-1',
  toolName: 'Bash',
  input: { command: 'git status' },
  decision,
  origin: { deviceId: null, ip: null },
  at,
});

const outcomeOf = (status: 'succeeded' | 'failed') => ({
  userId: owner,
  sessionId,
  toolUseId: 'tu-1',
  toolName: 'Bash',
  toolKind: 'shell' as const,
  outcome: { status, durationMs: 5, exitCode: status === 'failed' ? 1 : null },
  link: NO_LINK,
  at,
});

/** That a line was written, told to the live trail — plan 14, B-24, D-12. */
describe('the feed of the trail', () => {
  it('tells every listener, in order, until it lets go', () => {
    const feed = new InMemoryAuditFeed();
    const first: number[] = [];
    const second: number[] = [];
    const stop = feed.subscribe((_, notice) => first.push(notice.seq));
    feed.subscribe((_, notice) => second.push(notice.seq));

    feed.publish(owner, { source: 'entries', seq: 1, change: 'new' });
    stop();
    feed.publish(owner, { source: 'entries', seq: 2, change: 'new' });

    expect(first).toEqual([1]);
    expect(second).toEqual([1, 2]);
  });

  it('a writer built without a feed tells nobody, and does not fail', async () => {
    expect(SILENT_FEED.publish(owner, { source: 'events', seq: 1, change: 'new' })).toBeUndefined();
    expect(
      await new RecordToolInvocationUseCase(trailAnswering(1), new SequentialIds()).execute(
        invocation('recorded'),
      ),
    ).toBe('recorded');
  });

  it('an invocation that starts is new; a decision on one is an update — S-106', async () => {
    const { feed, heard } = listening();
    const useCase = new RecordToolInvocationUseCase(
      trailAnswering(7, 8),
      new SequentialIds(),
      feed,
    );

    await useCase.execute(invocation('recorded'));
    await useCase.execute(invocation('allowed'));

    expect(heard).toEqual([
      ['auth|owner', { source: 'entries', seq: 7, change: 'new' }],
      ['auth|owner', { source: 'entries', seq: 8, change: 'updated' }],
    ]);
  });

  it('a line the unique key absorbed, or a write that failed, tells nothing', async () => {
    const { feed, heard } = listening();

    await new RecordToolInvocationUseCase(trailAnswering(null), new SequentialIds(), feed).execute(
      invocation('denied'),
    );
    await new RecordToolInvocationUseCase(
      { append: () => Promise.reject(new Error('gone')) },
      new SequentialIds(),
      feed,
    ).execute(invocation('recorded'));
    const outcome = new RecordToolOutcomeUseCase(trailAnswering(null), new SequentialIds(), feed);
    await outcome.execute(outcomeOf('succeeded'));

    expect(heard).toEqual([]);
  });

  it('an outcome is an update of its invocation', async () => {
    const { feed, heard } = listening();

    await new RecordToolOutcomeUseCase(trailAnswering(9), new SequentialIds(), feed).execute(
      outcomeOf('failed'),
    );

    expect(heard).toEqual([['auth|owner', { source: 'entries', seq: 9, change: 'updated' }]]);
  });

  it('a fact of the account is new, in the trail of events', async () => {
    const { feed, heard } = listening();

    await new RecordAuditEventUseCase(
      new RecordingAuditEvents(),
      new SequentialIds(),
      feed,
    ).execute({
      userId: owner,
      kind: 'device.approved',
      subjectId: 'd-1',
      subjectLabel: 'Pixel 8',
      at,
    });

    expect(heard).toEqual([['auth|owner', { source: 'events', seq: 1, change: 'new' }]]);
  });
});
