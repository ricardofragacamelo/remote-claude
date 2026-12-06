import { describe, expect, it } from 'vitest';

import { RemindDecisionsUseCase } from '@application/decision';
import {
  DECISION_NOW,
  DECISION_OWNER,
  aQuestion,
  anOpening,
  recommending,
} from '../../../support/builders/decision.builder';
import { aDecisionBox } from './decision-harness';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('the deadline — D-09', () => {
  it('answers by the recommendations or expires, once, the ones already past included — S-17, S-18', async () => {
    const box = aDecisionBox();
    const deadline = new Date(DECISION_NOW.getTime() + MINUTE);
    const recommended = await box.open.execute(
      anOpening({ idempotencyKey: 'a', deadline, onDeadline: 'recommended' }),
    );
    const stopped = await box.open.execute(
      anOpening({ idempotencyKey: 'b', deadline, onDeadline: 'stop' }),
    );
    await box.open.execute(anOpening({ idempotencyKey: 'c' }));

    expect(await box.expire.execute()).toBe(0);
    box.clock.advance(HOUR);

    expect(await box.expire.execute()).toBe(2);
    expect(await box.expire.execute()).toBe(0);
    expect(box.decisions.rows.get(recommended.id)?.snapshot()).toMatchObject({
      status: 'answered',
      answeredBy: 'deadline',
    });
    expect(box.decisions.rows.get(stopped.id)?.status).toBe('expired');
    expect(box.events.events).toEqual(['opened', 'opened', 'opened', 'answered', 'superseded']);
  });

  it('loses to a person who answered first, with no event — S-67', async () => {
    const box = aDecisionBox();
    const deadline = new Date(DECISION_NOW.getTime() + MINUTE);
    await box.open.execute(anOpening({ deadline, onDeadline: 'stop' }));
    box.clock.advance(HOUR);
    box.decisions.beforeSettle = (id) => {
      const current = box.decisions.rows.get(id);
      if (current?.isOpen === true) {
        box.decisions.put(
          current.answer([{ questionId: 'q1', selected: ['a'], text: null, other: null }], {
            author: 'user',
            from: 'web',
            deviceId: null,
            at: box.clock.now(),
          }),
        );
      }
    };

    expect(await box.expire.execute()).toBe(0);
    expect(box.events.events).toEqual(['opened']);
  });
});

describe('the reminders — D-10', () => {
  it('reminds at 30 min, 2 h and 8 h, once each, one that blocks and nobody saw — S-63, S-64', async () => {
    const box = aDecisionBox();
    await box.open.execute(anOpening({ idempotencyKey: 'blocks' }));
    const seen = await box.open.execute(anOpening({ idempotencyKey: 'seen' }));
    await box.seen.execute(DECISION_OWNER, seen.id);
    await box.open.execute(anOpening({ idempotencyKey: 'free', blocks: null }));

    const at = async (ms: number) => {
      box.clock.set(new Date(DECISION_NOW.getTime() + ms));
      return box.remind.execute();
    };

    expect(await at(29 * MINUTE)).toBe(0);
    expect(await at(30 * MINUTE)).toBe(1);
    expect(await at(31 * MINUTE)).toBe(0);
    expect(await at(2 * HOUR)).toBe(1);
    expect(await at(8 * HOUR)).toBe(1);
    expect(await at(20 * HOUR)).toBe(0);
    expect(
      box.events.published.filter((entry) => entry.event === 'reminded').map((entry) => entry.step),
    ).toEqual([1, 2, 3]);
  });

  it('sends the latest step due once, after the backend was down through several', async () => {
    const box = aDecisionBox();
    await box.open.execute(anOpening());
    box.clock.set(new Date(DECISION_NOW.getTime() + 3 * HOUR));

    expect(await box.remind.execute()).toBe(1);
    expect(box.events.published.at(-1)?.step).toBe(2);
  });

  it('sends nothing when another pass recorded the step first, or there are no steps', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    box.clock.set(new Date(DECISION_NOW.getTime() + 31 * MINUTE));
    await box.decisions.recordReminder(opened.id, 0, 1);

    expect(await box.remind.execute()).toBe(0);
    expect(
      await new RemindDecisionsUseCase(box.decisions, box.events, box.clock, []).execute(),
    ).toBe(0);
  });

  it('loses the step to a pass that recorded it in between', async () => {
    const box = aDecisionBox();
    const opened = await box.open.execute(anOpening());
    box.clock.set(new Date(DECISION_NOW.getTime() + 31 * MINUTE));
    const original = box.decisions.recordReminder.bind(box.decisions);
    box.decisions.recordReminder = async (id, from, to) => {
      await original(id, from, to);
      return original(id, from, to);
    };

    expect(await box.remind.execute()).toBe(0);
    expect(box.decisions.rows.get(opened.id)?.snapshot().remindersSent).toBe(1);
  });
});

describe('the retention — D-12', () => {
  it('removes what closed thirty days ago, never an open one nor one of a run — S-23, S-65', async () => {
    const box = aDecisionBox();
    const old = await box.open.execute(anOpening({ idempotencyKey: 'old' }));
    await box.close.cancel(old.id, null);
    const ofARun = await box.open.execute(
      anOpening({ idempotencyKey: 'run', sourceRef: { runId: 'r1' } }),
    );
    await box.close.cancel(ofARun.id, null);
    await box.open.execute(
      anOpening({
        idempotencyKey: 'open',
        questions: [aQuestion('text', { recommendation: recommending({ text: 'x' }) })],
      }),
    );

    box.clock.advance(29 * 24 * HOUR);
    expect(await box.purge.execute()).toBe(0);
    box.clock.advance(2 * 24 * HOUR);
    expect(await box.purge.execute()).toBe(1);
    expect([...box.decisions.rows.keys()]).not.toContain(old.id);
    expect(box.decisions.rows.size).toBe(2);
  });
});
