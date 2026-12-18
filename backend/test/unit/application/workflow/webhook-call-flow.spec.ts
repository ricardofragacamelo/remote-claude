import { describe, expect, it } from 'vitest';

import type { StoredRun } from '@application/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { settle } from '../../../support/workflow/engine-harness';
import { answered, webhookEntry } from '../../../support/workflow/fake-webhooks';
import { mailHarness } from '../../../support/workflow/mail-harness';

function flow(steps: string): string {
  return `format: remote-claude/workflow@1\nname: Chamar\ntrigger: { on: manual }\nsteps:\n${steps}\n`;
}

const CALL_THEN_TELL = flow(
  '  hook: { action: webhook.call, url: "https://ci.example.com/hooks/build", body: \'{"run": "{{ run.id }}"}\', next: [{ goto: tell }] }\n  tell: { action: notify, message: "{{ steps.hook.output.status }}" }',
);

function errorOf(run: StoredRun) {
  return run.steps.find((entry) => entry.error !== null)?.error ?? null;
}

function hookEntries(run: StoredRun) {
  return run.steps.filter((entry) => entry.step === 'hook');
}

/** `webhook.call` inside the engine (plan 37, B-10). */
describe('a run that calls a webhook', () => {
  it('outputs status, ok and the whole body, and goes on — S-63', async () => {
    const w = mailHarness();
    w.caller.answers.push(answered(200, '{"build":"queued"}'));
    const run = await w.read(await w.run(CALL_THEN_TELL));

    expect(run.status).toBe('succeeded');
    expect(hookEntries(run)[0]?.output).toEqual({
      status: 200,
      ok: true,
      body: '{"build":"queued"}',
    });
    expect(w.caller.calls[0]?.body).toBe(`{"run": "${run.id}"}`);
    expect(w.engine.notify.count('tell')).toBe(1);
  });

  it('fails a 404 once, and a 500 after the three attempts, with the status — S-63', async () => {
    const notFound = mailHarness();
    notFound.caller.answers.push(answered(404));
    const missing = await notFound.read(await notFound.run(CALL_THEN_TELL));
    expect(errorOf(missing)).toMatchObject({
      kind: 'deliveryFailed',
      params: { channel: 'webhook', outcome: 'status', status: 404 },
      remediations: ['retry', 'ignoreAndContinue', 'stop'],
    });
    expect(notFound.caller.calls).toHaveLength(1);

    const down = mailHarness();
    down.caller.answers.push(answered(500), answered(502), answered(500));
    const failed = await down.read(await down.run(CALL_THEN_TELL));
    expect(errorOf(failed)).toMatchObject({
      params: { channel: 'webhook', outcome: 'status', status: 500 },
    });
    expect(down.caller.calls.map((call) => call.idempotencyKey)).toEqual(
      Array(3).fill(`${failed.id}-0-hook-1`),
    );
  });

  it('fails without calling when the entry left the allowlist after the activation — S-62', async () => {
    const w = mailHarness();
    const workflowId = await w.active(CALL_THEN_TELL);
    w.webhooks.entries = [webhookEntry({ origin: 'https://other.example.com' })];
    const started = await w.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');
    await w.engine.executor.advance(started.runId as string);
    await settle();
    const run = await w.read(started.runId as string);

    expect(errorOf(run)).toMatchObject({
      kind: 'deliveryFailed',
      params: { channel: 'webhook', outcome: 'refusedByPolicy' },
    });
    expect(w.caller.calls).toEqual([]);
    expect(w.deliveries.rows.size).toBe(0);
  });

  it('sends different keys and keeps two deliveries for two runs at once — S-65', async () => {
    const w = mailHarness();
    const workflowId = await w.active(
      CALL_THEN_TELL.replace('steps:\n', 'limits: { concurrency: parallel }\nsteps:\n'),
    );
    const first = await w.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');
    const second = await w.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');
    await Promise.all([
      w.engine.executor.advance(first.runId as string),
      w.engine.executor.advance(second.runId as string),
    ]);
    await settle();

    const keys = w.caller.calls.map((call) => call.idempotencyKey);
    expect(new Set(keys).size).toBe(2);
    expect(w.deliveries.rows.size).toBe(2);
  });

  it('calls again with the same Idempotency-Key on retry after a 500 — S-66', async () => {
    const w = mailHarness();
    w.caller.answers.push(answered(500), answered(500), answered(500));
    const runId = await w.run(CALL_THEN_TELL);
    const seq = (await w.read(runId)).steps.find((entry) => entry.error !== null)?.seq as number;

    await w.engine.remediations.apply({
      runId,
      userId: WORKFLOW_OWNER,
      error: seq,
      action: 'retry',
      from: 'web',
    });
    await settle();

    expect((await w.read(runId)).status).toBe('succeeded');
    expect(new Set(w.caller.calls.map((call) => call.idempotencyKey))).toEqual(
      new Set([`${runId}-0-hook-1`]),
    );
    expect(w.caller.calls).toHaveLength(4);
  });

  it('fails an answer too large once, and the retry calls again with the same key — S-125', async () => {
    const w = mailHarness();
    w.caller.answers.push({ kind: 'failed', entry: 'CI', outcome: 'responseTooLarge' });
    const runId = await w.run(CALL_THEN_TELL);
    const failed = await w.read(runId);

    expect(errorOf(failed)).toMatchObject({
      params: { channel: 'webhook', outcome: 'responseTooLarge' },
    });
    expect(w.caller.calls).toHaveLength(1);

    await w.engine.remediations.apply({
      runId,
      userId: WORKFLOW_OWNER,
      error: failed.steps.find((entry) => entry.error !== null)?.seq as number,
      action: 'retry',
      from: 'web',
    });
    await settle();

    expect((await w.read(runId)).status).toBe('succeeded');
    expect(w.caller.calls.map((call) => call.idempotencyKey)).toEqual([
      `${runId}-0-hook-1`,
      `${runId}-0-hook-1`,
    ]);
  });

  it('puts every call in the trail with the entry, the status and the outcome — S-67', async () => {
    const w = mailHarness();
    w.caller.answers.push(answered(500), answered(200, 'ok'));
    await w.run(CALL_THEN_TELL);

    const delivered = w.trail.filter((entry) => entry.kind === 'workflow.delivered');
    expect(delivered.map((entry) => entry.details)).toEqual([
      {
        channel: 'webhook',
        step: 'hook',
        visit: 1,
        entry: 'CI',
        status: 200,
        bytes: 2,
        attempts: 2,
        outcome: 'accepted',
      },
    ]);
    expect(JSON.stringify(delivered)).not.toContain('ci.example.com');
  });
});

describe('a call left uncertain by a crash — S-64, D-16', () => {
  /** A run whose `webhook.call` was `running` when the process stopped, the delivery as [left]. */
  async function crashed(left: 'sending' | 'sent') {
    const w = mailHarness();
    const workflowId = await w.active(CALL_THEN_TELL);
    const started = await w.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');
    const runId = started.runId as string;
    const call = w.caller.call.bind(w.caller);
    // The first process stops while the call is on the wire: nothing after it is written.
    w.caller.call = (request) => {
      w.caller.calls.push(request);
      return new Promise(() => undefined);
    };
    void w.engine.executor.advance(runId);
    await settle();
    const row = [...w.deliveries.rows.values()][0];
    expect(row).toMatchObject({ status: 'sending' });
    if (left === 'sent' && row !== undefined) {
      w.deliveries.rows.set(row.id, {
        ...row,
        status: 'sent',
        outcome: 'accepted',
        attempts: 1,
        answer: { status: 200, ok: true, body: 'kept' },
      });
    }
    w.caller.call = call;
    return { w, runId };
  }

  it('does not call again a delivery already sent, and outputs the answer it kept — S-64', async () => {
    const { w, runId } = await crashed('sent');

    await w.restart().recovery.recover();
    await settle();
    const run = await w.read(runId);

    expect(run.status).toBe('succeeded');
    expect(w.caller.calls).toHaveLength(1);
    expect(hookEntries(run).at(-1)?.output).toEqual({ status: 200, ok: true, body: 'kept' });
  });

  it('calls an uncertain one again once, with the same Idempotency-Key — S-64', async () => {
    const { w, runId } = await crashed('sending');

    await w.restart().recovery.recover();
    await settle();
    const run = await w.read(runId);

    expect(run.status).toBe('succeeded');
    expect(w.caller.calls.map((call) => call.idempotencyKey)).toEqual([
      `${runId}-0-hook-1`,
      `${runId}-0-hook-1`,
    ]);
    expect([...w.deliveries.rows.values()][0]).toMatchObject({ status: 'sent', resendCount: 1 });
  });
});
