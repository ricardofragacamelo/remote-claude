import { describe, expect, it } from 'vitest';

import { RECENT_DECISIONS_PAGE } from '@application/decision';
import { DecisionNotFoundError, DecisionNotOwnedError } from '@domain/decision';
import {
  DECISION_OWNER,
  DECISION_STRANGER,
  aPendingPermission,
  anOpening,
} from '../../../support/builders/decision.builder';
import { aDecisionBox } from './decision-harness';

describe('reading the box (plan 31, B-07, B-08)', () => {
  it('lists the opened and the projected in the order of the box — S-37, S-45', async () => {
    const box = aDecisionBox();
    await box.open.execute(anOpening({ idempotencyKey: 'rest', blocks: null }));
    await box.open.execute(anOpening({ idempotencyKey: 'item', blocks: 'item' }));
    await box.open.execute(anOpening({ idempotencyKey: 'run', blocks: 'run' }));
    box.pending.pending.push(aPendingPermission({ requestId: 'r1', kind: 'plan' }));

    const listing = await box.read.open(DECISION_OWNER);

    expect(listing.items.map((item) => item.blocks)).toEqual(['run', 'session', 'item', null]);
    expect(listing.items[1]).toMatchObject({
      id: 'permission:r1',
      source: 'plan',
      session: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
      permissionRequestId: 'r1',
      evidence: [
        { kind: 'session', ref: '01J0ABCDEFGHJKMNPQRSTVWXYZ' },
        { kind: 'folder', ref: '/srv/app' },
      ],
    });
    expect(listing).toMatchObject({ open: 4, nextCursor: null });
  });

  it('leaves the folder out of the evidence of a request whose session has none', async () => {
    const box = aDecisionBox();
    box.pending.pending.push(aPendingPermission({ folder: null }));

    expect((await box.read.open(DECISION_OWNER)).items[0]?.evidence).toEqual([
      { kind: 'session', ref: '01J0ABCDEFGHJKMNPQRSTVWXYZ' },
    ]);
  });

  it('never shows the decisions nor the requests of somebody else — S-40', async () => {
    const box = aDecisionBox();
    await box.open.execute(anOpening({ userId: DECISION_STRANGER }));
    box.pending.pending.push(aPendingPermission({ userId: DECISION_STRANGER.value }));

    expect((await box.read.open(DECISION_OWNER)).items).toEqual([]);
  });

  it('pages the closed ones, newest first, with how many still wait', async () => {
    const box = aDecisionBox();
    for (let index = 0; index <= RECENT_DECISIONS_PAGE; index += 1) {
      const view = await box.open.execute(anOpening({ idempotencyKey: `k${String(index)}` }));
      box.clock.advance(1_000);
      await box.close.cancel(view.id, null);
    }
    await box.open.execute(anOpening({ idempotencyKey: 'waiting' }));

    const first = await box.read.recent(DECISION_OWNER, null);
    const second = await box.read.recent(DECISION_OWNER, first.nextCursor);

    expect(first.items).toHaveLength(RECENT_DECISIONS_PAGE);
    expect(first.open).toBe(1);
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
  });

  it('reads one, open, projected or ended — S-48', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    box.pending.pending.push(aPendingPermission({ requestId: 'r1' }));

    expect((await box.read.one(DECISION_OWNER, opened.id)).id).toBe(opened.id);
    expect((await box.read.one(DECISION_OWNER, 'permission:r1')).request).toEqual(
      aPendingPermission().payload,
    );
  });

  it('refuses one that is not there, a request no longer pending, and one of somebody else', async () => {
    const box = aDecisionBox();
    const theirs = await box.open.execute(anOpening({ userId: DECISION_STRANGER }));

    await expect(box.read.one(DECISION_OWNER, 'nope')).rejects.toThrow(DecisionNotFoundError);
    await expect(box.read.one(DECISION_OWNER, 'permission:gone')).rejects.toThrow(
      DecisionNotFoundError,
    );
    await expect(box.read.one(DECISION_OWNER, theirs.id)).rejects.toThrow(DecisionNotOwnedError);
  });
});

describe('marking a decision seen — D-11, D-24', () => {
  it('keeps the first instant — S-35', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());

    await box.seen.execute(DECISION_OWNER, opened.id);
    const first = box.decisions.rows.get(opened.id)?.snapshot().seenAt;
    box.clock.advance(60_000);
    await box.seen.execute(DECISION_OWNER, opened.id);

    expect(first).toEqual(box.decisions.rows.get(opened.id)?.snapshot().seenAt);
    expect(first).not.toBeNull();
  });

  it('does nothing on a projected one, and looks nothing up — S-101', async () => {
    const box = aDecisionBox();
    box.decisions.failure = new Error('must not be read');

    await expect(box.seen.execute(DECISION_OWNER, 'permission:anything')).resolves.toBeUndefined();
  });

  it('refuses one that is not there and one of somebody else', async () => {
    const box = aDecisionBox();
    const theirs = await box.open.execute(anOpening({ userId: DECISION_STRANGER }));

    await expect(box.seen.execute(DECISION_OWNER, 'nope')).rejects.toThrow(DecisionNotFoundError);
    await expect(box.seen.execute(DECISION_OWNER, theirs.id)).rejects.toThrow(
      DecisionNotOwnedError,
    );
  });
});
