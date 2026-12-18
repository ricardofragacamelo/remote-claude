import { beforeEach, describe, expect, it } from 'vitest';

import { DeliveryLedger } from '@application/workflow';
import type { DeliveryAttemptResult, DeliveryKey } from '@application/workflow';
import { InMemoryWorkflowDeliveries } from '../../../support/fakes/in-memory-mail';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const KEY: DeliveryKey = { runId: 'run-1', item: null, step: 'mail', visit: 1, channel: 'mail' };
const NOW = new Date('2026-12-18T10:00:00.000Z');

let store: InMemoryWorkflowDeliveries;
let waits: number[];

beforeEach(() => {
  store = new InMemoryWorkflowDeliveries();
  waits = [];
});

function ledger(instance = 'this-process'): DeliveryLedger {
  return new DeliveryLedger({
    store,
    ids: new SequentialIds(),
    now: () => NOW,
    sleep: (ms) => Promise.resolve(void waits.push(ms)),
    instance,
    random: () => 0.5,
  });
}

/** An attempt that answers [answers] in order, `accepted` once they run out, and counts its calls. */
function attempts(...answers: (DeliveryAttemptResult | Error)[]) {
  const references: string[] = [];
  const attempt = (reference: string): Promise<DeliveryAttemptResult> => {
    references.push(reference);
    const answer = answers.shift() ?? { outcome: 'accepted' };
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  return { attempt, references };
}

const reference = () => '<m-1@example.com>';
const unreachable: DeliveryAttemptResult = { outcome: 'unreachable', retryable: true };

describe('a delivery, once per key — plan 37, B-06, D-16', () => {
  it('writes the delivery sending before the call, and sent after it', async () => {
    const calls = attempts();
    const outcome = await ledger().deliver(KEY, reference, async (ref) => {
      expect([...store.rows.values()][0]).toMatchObject({ status: 'sending', reference: ref });
      return calls.attempt(ref);
    });

    expect(outcome).toEqual({
      kind: 'delivered',
      reference: '<m-1@example.com>',
      how: 'sent',
      attempts: 1,
      answer: null,
    });
    expect([...store.rows.values()][0]).toMatchObject({
      status: 'sent',
      outcome: 'accepted',
      attempts: 1,
    });
  });

  it('never sends a key already sent — S-28', async () => {
    await ledger().deliver(KEY, reference, attempts().attempt);
    const again = attempts();
    expect(
      await ledger('after-a-restart').deliver(KEY, () => '<m-2@example.com>', again.attempt),
    ).toEqual({
      kind: 'delivered',
      reference: '<m-1@example.com>',
      how: 'already',
      attempts: 1,
      answer: null,
    });
    expect(again.references).toEqual([]);
  });

  it('sends a new visit of the same step under another key — S-29', async () => {
    const calls = attempts();
    const sending = ledger();
    await sending.deliver(KEY, reference, calls.attempt);
    await sending.deliver({ ...KEY, visit: 2 }, () => '<m-2@example.com>', calls.attempt);
    expect(calls.references).toEqual(['<m-1@example.com>', '<m-2@example.com>']);
  });

  it('joins two deliveries of the same key at once into one call — S-31', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const slow = async (): Promise<DeliveryAttemptResult> => {
      calls += 1;
      await gate;
      return { outcome: 'accepted' };
    };
    const sending = ledger();
    const first = sending.deliver(KEY, reference, slow);
    const second = sending.deliver(KEY, reference, slow);
    release();

    expect(await Promise.all([first, second])).toEqual([await first, await first]);
    expect(calls).toBe(1);
    expect(store.rows.size).toBe(1);
  });

  it('tries what may pass three times by the policy, and gives up with the outcome — S-32', async () => {
    const calls = attempts(unreachable, unreachable, unreachable);
    expect(await ledger().deliver(KEY, reference, calls.attempt)).toEqual({
      kind: 'failed',
      reference: '<m-1@example.com>',
      outcome: 'unreachable',
      attempts: 3,
    });
    expect(waits).toEqual([1_000, 4_000]);
    expect([...store.rows.values()][0]).toMatchObject({
      status: 'failed',
      outcome: 'unreachable',
      attempts: 3,
    });
  });

  it('waits what the server asked, and delivers when it comes back', async () => {
    const calls = attempts({ outcome: 'timeout', retryable: true, retryAfterMs: 2_500 });
    expect(await ledger().deliver(KEY, reference, calls.attempt)).toMatchObject({
      kind: 'delivered',
      attempts: 2,
    });
    expect(waits).toEqual([2_500]);
  });

  it('never tries a refusal again — S-34', async () => {
    const calls = attempts({ outcome: 'refused', retryable: false, params: { status: 550 } });
    expect(await ledger().deliver(KEY, reference, calls.attempt)).toEqual({
      kind: 'failed',
      reference: '<m-1@example.com>',
      outcome: 'refused',
      attempts: 1,
      params: { status: 550 },
    });
    expect(calls.references).toHaveLength(1);
    expect(waits).toEqual([]);
  });

  it('sends a failed one again when a person retries, with the same reference — S-33', async () => {
    await ledger().deliver(
      KEY,
      reference,
      attempts({ outcome: 'refused', retryable: false }).attempt,
    );
    const retry = attempts();
    expect(await ledger().deliver(KEY, () => '<new@example.com>', retry.attempt)).toMatchObject({
      kind: 'delivered',
      how: 'sent',
    });
    expect(retry.references).toEqual(['<m-1@example.com>']);
  });

  it('resends an uncertain delivery once, with its reference — S-30', async () => {
    store.leftSending(KEY, '<left@example.com>');
    const resend = attempts();
    expect(await ledger().deliver(KEY, reference, resend.attempt)).toEqual({
      kind: 'delivered',
      reference: '<left@example.com>',
      how: 'resent',
      attempts: 2,
      answer: null,
    });
    expect(resend.references).toEqual(['<left@example.com>']);
    expect([...store.rows.values()][0]).toMatchObject({
      status: 'sent',
      resendCount: 1,
      claimedBy: 'this-process',
    });
  });

  it('gives up as unknown when the resend fails, or was left uncertain again — S-126', async () => {
    store.leftSending(KEY, '<left@example.com>');
    expect(await ledger().deliver(KEY, reference, attempts(unreachable).attempt)).toMatchObject({
      kind: 'failed',
      outcome: 'unknown',
    });

    store.rows.clear();
    store.leftSending(KEY, '<left@example.com>', 1);
    const never = attempts();
    expect(await ledger().deliver(KEY, reference, never.attempt)).toMatchObject({
      kind: 'failed',
      outcome: 'unknown',
    });
    expect(never.references).toEqual([]);
    expect([...store.rows.values()][0]).toMatchObject({ status: 'failed', outcome: 'unknown' });
  });

  it('lets only one process resend; the other answers as it finds it — S-127', async () => {
    const left = store.leftSending(KEY, '<left@example.com>');
    await store.claimResend(left.id, 'the-other-process');
    const late = attempts();
    expect(await ledger().deliver(KEY, reference, late.attempt)).toMatchObject({
      kind: 'failed',
      outcome: 'unknown',
    });
    expect(late.references).toEqual([]);

    await store.finish(left.id, { status: 'sent', outcome: 'accepted', attempts: 2, at: NOW });
    await store.claimResend(left.id, 'x');
    expect(await ledger().deliver(KEY, reference, late.attempt)).toMatchObject({
      kind: 'delivered',
      how: 'already',
    });
  });

  it('answers a failed one another process reopened first as it finds it', async () => {
    await ledger().deliver(
      KEY,
      reference,
      attempts({ outcome: 'refused', retryable: false }).attempt,
    );
    const row = [...store.rows.values()][0];
    store.reopen = () => Promise.resolve(false);
    expect(await ledger().deliver(KEY, reference, attempts().attempt)).toMatchObject({
      kind: 'failed',
      outcome: 'unknown',
      reference: row?.reference,
    });
    store.read = () => Promise.resolve(null);
    expect(await ledger().deliver(KEY, reference, attempts().attempt)).toEqual({
      kind: 'failed',
      reference: '',
      outcome: 'unknown',
      attempts: 0,
    });
  });

  it('leaves a delivery whose attempt threw failed as unknown, and lets the throw go on', async () => {
    await expect(
      ledger().deliver(KEY, reference, attempts(new Error('boom')).attempt),
    ).rejects.toThrow('boom');
    expect([...store.rows.values()][0]).toMatchObject({ status: 'failed', outcome: 'unknown' });
  });

  it('uses the shared policy and Math.random when it is told nothing', async () => {
    const plain = new DeliveryLedger({
      store,
      ids: new SequentialIds(),
      now: () => NOW,
      sleep: (ms) => Promise.resolve(void waits.push(ms)),
      instance: 'p',
    });
    await plain.deliver(KEY, reference, attempts(unreachable).attempt);
    expect(waits).toHaveLength(1);
    expect(waits[0]).toBeGreaterThanOrEqual(800);
    expect(waits[0]).toBeLessThanOrEqual(1_200);
  });

  it('keeps the answer of a webhook with the delivery, and says it again for the same key — D-39', async () => {
    const answer = { status: 200, ok: true, body: 'done' };
    const first = await ledger().deliver(
      { ...KEY, channel: 'webhook' },
      () => 'run-1-0-hook-1',
      () => Promise.resolve({ outcome: 'accepted', answer }),
    );
    const again = await ledger('after-a-restart').deliver(
      { ...KEY, channel: 'webhook' },
      () => 'never',
      () => Promise.reject(new Error('not called')),
    );

    expect(first).toMatchObject({ how: 'sent', answer });
    expect(again).toMatchObject({ how: 'already', answer, reference: 'run-1-0-hook-1' });
    expect([...store.rows.values()][0]?.answer).toEqual(answer);
  });
});
