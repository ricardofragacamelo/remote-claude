import { beforeEach, describe, expect, it } from 'vitest';

import { attemptOf, DeliveryLedger, WebhookCallAction } from '@application/workflow';
import type { ActionContext, WorkflowTrailEntry } from '@application/workflow';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryWorkflowDeliveries } from '../../../support/fakes/in-memory-mail';
import { SequentialIds } from '../../../support/fakes/sequential-ids';
import { context, run } from '../../../support/workflow/action-context';
import {
  answered,
  FakeWebhookAllowlist,
  FakeWebhookCaller,
} from '../../../support/workflow/fake-webhooks';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';

const NOW = new Date('2026-12-18T10:00:00.000Z');
const URL_IN = 'https://ci.example.com/hooks/build';

let caller: FakeWebhookCaller;
let allowlist: FakeWebhookAllowlist;
let store: InMemoryWorkflowDeliveries;
let trail: WorkflowTrailEntry[];

beforeEach(() => {
  caller = new FakeWebhookCaller();
  allowlist = new FakeWebhookAllowlist();
  store = new InMemoryWorkflowDeliveries();
  trail = [];
});

function action(): WebhookCallAction {
  return new WebhookCallAction({
    caller,
    allowlist,
    ledger: new DeliveryLedger({
      store,
      ids: new SequentialIds(),
      now: () => NOW,
      sleep: () => Promise.resolve(),
      instance: 'p-1',
      random: () => 0.5,
    }),
    trail: { record: (entry) => Promise.resolve(void trail.push(entry)) },
    clock: new FixedClock(NOW),
  });
}

function hook(fields: Record<string, unknown>, overrides: Partial<ActionContext> = {}) {
  const base = context({ url: URL_IN, ...fields }, overrides);
  const step = { ...base.step, name: 'hook', action: 'webhook.call' };
  return {
    ...base,
    step,
    run: run({ userId: WORKFLOW_OWNER }),
    scope: { inputs: { name: 'Ana "the" builder', count: 2 } },
    ...overrides,
  };
}

describe('webhook.call — plan 37, B-10', () => {
  it('posts the JSON body it rendered, with the key of the run, batch, step and visit', async () => {
    const outcome = await action().start(
      hook(
        { body: '{"who": "{{ inputs.name }}", "n": {{ inputs.count }}}', method: 'PUT' },
        { item: 2, visit: 3 },
      ),
    );

    expect(outcome).toEqual({
      kind: 'succeeded',
      output: { status: 200, ok: true, body: '{"ok":1}' },
    });
    expect(caller.calls).toEqual([
      {
        userId: WORKFLOW_OWNER,
        url: URL_IN,
        method: 'PUT',
        body: '{"who": "Ana \\"the\\" builder", "n": 2}',
        idempotencyKey: 'run-1-2-hook-3',
      },
    ]);
    expect([...store.rows.values()][0]).toMatchObject({
      key: { channel: 'webhook', item: 2, visit: 3, step: 'hook' },
      reference: 'run-1-2-hook-3',
      status: 'sent',
      answer: { status: 200, ok: true, body: '{"ok":1}' },
    });
  });

  it('sends no body when the step writes none, and drops the fragment of the url', async () => {
    await action().start(hook({ url: `${URL_IN}#part` }));

    expect(caller.calls[0]).toMatchObject({ url: URL_IN, body: null, method: 'POST' });
    expect(caller.calls[0]?.idempotencyKey).toBe('run-1-0-hook-1');
  });

  it('refuses, calling nothing, a body that does not render as JSON — D-40', async () => {
    const outcome = await action().start(hook({ body: '{"a": 1' }));

    expect(outcome).toEqual({
      kind: 'failed',
      error: {
        kind: 'deliveryFailed',
        params: { channel: 'webhook', outcome: 'refusedByPolicy' },
      },
    });
    expect(caller.calls).toEqual([]);
    expect(store.rows.size).toBe(0);
    expect(trail[0]?.details).toMatchObject({ entry: null, outcome: 'refusedByPolicy' });
  });

  it('answers a redirect it could not follow as its output, with the Location — D-11', async () => {
    caller.answers.push(answered(302, '', 'https://elsewhere.example.com/'));

    expect(await action().start(hook({}))).toEqual({
      kind: 'succeeded',
      output: { status: 302, ok: false, body: '', location: 'https://elsewhere.example.com/' },
    });
  });

  it('fails with the status of a 4xx, once, and keeps the entry in the trail', async () => {
    caller.answers.push(answered(404, 'nope'));

    expect(await action().start(hook({}))).toEqual({
      kind: 'failed',
      error: {
        kind: 'deliveryFailed',
        params: { channel: 'webhook', outcome: 'status', status: 404 },
      },
    });
    expect(caller.calls).toHaveLength(1);
    expect(trail[0]?.details).toEqual({
      channel: 'webhook',
      step: 'hook',
      visit: 1,
      entry: 'CI',
      status: 404,
      bytes: 4,
      attempts: 1,
      outcome: 'status',
    });
  });

  it('says the label of the entry it matched when the call never answered', async () => {
    caller.answers.push({ kind: 'failed', entry: null, outcome: 'refusedByPolicy' });

    await action().start(hook({}));

    expect(trail[0]?.details).toMatchObject({ entry: 'CI', status: null, bytes: 0 });
  });

  it('outputs nothing more than what was kept, for a delivery sent before with no answer', async () => {
    store.rows.set('old', {
      id: 'old',
      key: { runId: 'run-1', item: null, step: 'hook', visit: 1, channel: 'webhook' },
      reference: 'run-1-0-hook-1',
      status: 'sent',
      outcome: 'accepted',
      attempts: 1,
      resendCount: 0,
      claimedBy: 'p-0',
    });

    expect(await action().start(hook({}))).toEqual({ kind: 'succeeded', output: {} });
    expect(caller.calls).toEqual([]);
  });
});

describe('what an attempt comes to — plan 37, B-10', () => {
  it('takes 2xx and a stopped redirect; retries 5xx, no connection and time; never the rest', () => {
    expect(attemptOf(answered(201, 'x'))).toEqual({
      outcome: 'accepted',
      answer: { status: 201, ok: true, body: 'x' },
    });
    expect(attemptOf(answered(308, '', '/x'))).toEqual({
      outcome: 'accepted',
      answer: { status: 308, ok: false, body: '', location: '/x' },
    });
    expect(attemptOf(answered(503))).toEqual({
      outcome: 'status',
      retryable: true,
      params: { status: 503 },
    });
    expect(attemptOf(answered(429))).toMatchObject({ retryable: false });
    for (const [outcome, retryable] of [
      ['unreachable', true],
      ['timeout', true],
      ['refusedByPolicy', false],
      ['responseTooLarge', false],
    ] as const) {
      expect(attemptOf({ kind: 'failed', entry: 'CI', outcome })).toEqual({ outcome, retryable });
    }
  });
});
