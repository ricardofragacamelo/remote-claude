import { describe, expect, it } from 'vitest';

import type { DecisionChange, DecisionView } from '@application/decision';
import {
  DECISION_OWNER,
  DECISION_STRANGER,
  aPendingPermission,
  anOpening,
} from '../../../support/builders/decision.builder';
import { aDecisionBox } from './decision-harness';

/** A sink that keeps what it was sent. */
function aSink() {
  const sent: { followId: string; change: DecisionChange; id: string }[] = [];
  return {
    sent,
    send: (followId: string, change: DecisionChange, decision: DecisionView) => {
      sent.push({ followId, change, id: decision.id });
    },
  };
}

describe('following the box (plan 31, B-09)', () => {
  it('tells every follow of the owner, and nobody else — S-51, S-52', async () => {
    const box = aDecisionBox();
    const mine = aSink();
    const mineToo = aSink();
    const theirs = aSink();
    box.follow.follow('c1', DECISION_OWNER, mine);
    box.follow.follow('c2', DECISION_OWNER, mineToo);
    box.follow.follow('c3', DECISION_STRANGER, theirs);
    const view = await box.open.execute(anOpening());

    expect(box.follow.announce('opened', view)).toBe(2);
    expect(mine.sent.map((entry) => entry.change)).toEqual(['opened']);
    expect(mineToo.sent).toHaveLength(1);
    expect(theirs.sent).toEqual([]);
  });

  it('counts the follows of a connection, unfollows idempotently and releases a closed one — S-54, S-55', () => {
    const box = aDecisionBox();
    const followId = box.follow.follow('c1', DECISION_OWNER, aSink());
    box.follow.follow('c1', DECISION_OWNER, aSink());
    box.follow.follow('c2', DECISION_OWNER, aSink());

    expect(box.follow.followedBy('c1')).toBe(2);
    expect(box.follow.unfollow('c2', followId)).toBe(false);
    expect(box.follow.unfollow('c1', followId)).toBe(true);
    expect(box.follow.unfollow('c1', followId)).toBe(false);
    expect(box.follow.release('c1')).toBe(1);
    expect(box.follow.release('c1')).toBe(0);
    expect(box.follow.count).toBe(1);
  });
});

describe('projecting the requests of the sessions (B-07)', () => {
  it('opens on a request, answers on a person, supersedes on the deadline or the session — S-41', () => {
    const box = aDecisionBox();
    const request = aPendingPermission({ requestId: 'r1' });
    const at = new Date('2026-12-06T12:01:00.000Z');

    box.project.requested(request);
    box.project.settled(request, { byPerson: true, at, from: 'mobile', deviceId: 'dev-1' });
    box.project.settled(request, { byPerson: false, at, from: null, deviceId: null });

    expect(box.events.published.map((entry) => [entry.event, entry.decision.status])).toEqual([
      ['opened', 'open'],
      ['answered', 'answered'],
      ['superseded', 'superseded'],
    ]);
    expect(box.events.published[1]?.decision).toMatchObject({
      answeredBy: 'user',
      answeredFrom: 'mobile',
      answeredByDeviceId: 'dev-1',
      answeredAt: at,
      closedReason: null,
    });
    expect(box.events.published[2]?.decision).toMatchObject({
      answeredBy: null,
      closedReason: 'requestEnded',
    });
  });
});
