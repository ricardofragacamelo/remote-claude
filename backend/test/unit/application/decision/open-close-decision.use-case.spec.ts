import { describe, expect, it } from 'vitest';

import { DecisionInvalidError, DecisionNotFoundError } from '@domain/decision';
import { anOpening } from '../../../support/builders/decision.builder';
import { aDecisionBox } from './decision-harness';

describe('opening and withdrawing a decision (plan 31, B-06)', () => {
  it('opens, keeps and publishes the decision — S-26', async () => {
    const box = aDecisionBox();

    const view = await box.open.execute(anOpening());

    expect(view).toMatchObject({
      status: 'open',
      title: 'Pick a way',
      session: null,
      request: null,
    });
    expect(box.decisions.rows.size).toBe(1);
    expect(box.events.events).toEqual(['opened']);
  });

  it('returns the same decision for the same key, with one event only — S-25', async () => {
    const box = aDecisionBox();

    const first = await box.open.execute(anOpening());
    const again = await box.open.execute(anOpening({ title: 'Something else' }));

    expect(again.id).toBe(first.id);
    expect(again.title).toBe('Pick a way');
    expect(box.events.events).toEqual(['opened']);
  });

  it('refuses a decision that cannot be drawn, keeping nothing', async () => {
    const box = aDecisionBox();

    await expect(box.open.execute(anOpening({ questions: [] }))).rejects.toThrow(
      DecisionInvalidError,
    );
    expect(box.decisions.rows.size).toBe(0);
  });

  it('withdraws or cancels an open one with an event, and leaves an answered one alone — S-30', async () => {
    const box = aDecisionBox();
    const run = await box.open.execute(anOpening({ idempotencyKey: 'a' }));
    const item = await box.open.execute(anOpening({ idempotencyKey: 'b' }));

    const superseded = await box.close.supersede(run.id, 'run stopped');
    const cancelled = await box.close.cancel(item.id, null);
    const again = await box.close.supersede(run.id, 'twice');

    expect(superseded).toMatchObject({ status: 'superseded', closedReason: 'run stopped' });
    expect(cancelled.status).toBe('cancelled');
    expect(again).toMatchObject({ status: 'superseded', closedReason: 'run stopped' });
    expect(box.events.events).toEqual(['opened', 'opened', 'superseded', 'superseded']);
  });

  it('says nothing when another write closed it first', async () => {
    const box = aDecisionBox();
    const view = await box.open.execute(anOpening());
    box.decisions.beforeSettle = (id) => {
      const current = box.decisions.rows.get(id);
      if (current !== undefined) {
        box.decisions.put(current.close('cancelled', 'first', box.clock.now()));
      }
    };

    const closed = await box.close.supersede(view.id, 'second');

    expect(closed.status).toBe('cancelled');
    expect(box.events.events).toEqual(['opened']);
  });

  it('refuses withdrawing a decision that is not there', async () => {
    await expect(aDecisionBox().close.supersede('nope', null)).rejects.toThrow(
      DecisionNotFoundError,
    );
  });
});
