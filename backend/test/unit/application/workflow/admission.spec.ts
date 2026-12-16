import { describe, expect, it } from 'vitest';

import { checkedInputs, effectiveLimits, triggerFactOf } from '@application/workflow';
import type { TriggerFact } from '@application/workflow';
import { DEFAULT_LIMITS, WorkflowInputsInvalidError } from '@domain/workflow';
import { WORKFLOW_NOW, WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { triggered, triggerHarness } from '../../../support/workflow/trigger-harness';
import { CEILINGS } from '../../../support/workflow/workflows';

function fact(
  eventId: string,
  depth = 0,
  userId = WORKFLOW_OWNER,
  origin: 'human' | 'workflow' = 'human',
): TriggerFact {
  return triggerFactOf({
    name: 'session.closed',
    eventId,
    at: WORKFLOW_NOW,
    reason: 'completed',
    session: {
      id: 's',
      userId,
      workspace: '/w',
      engine: 'claude',
      conversation: null,
      origin,
      workflowRunId: null,
      item: null,
      depth,
    },
  });
}

const on = (limits = '') => triggered('trigger: { on: session.closed }', limits);

describe('the admission — plan 32, B-18', () => {
  it('skips a second run while one runs, and refuses it by hand — S-81', async () => {
    const harness = triggerHarness();
    const id = await harness.active(on());

    expect((await harness.triggers.onFact(fact('e1')))[0]?.outcome.kind).toBe('created');
    expect((await harness.triggers.onFact(fact('e2')))[0]?.outcome).toEqual({
      kind: 'discarded',
      reason: 'concurrency',
      limit: 1,
    });
    await expect(harness.manual.start(id, WORKFLOW_OWNER, {}, 'web')).rejects.toMatchObject({
      code: 'WORKFLOW_ALREADY_RUNNING',
      params: { maxParallel: 1 },
    });
    expect(harness.discarded.map((entry) => entry.reason)).toEqual(['concurrency', 'concurrency']);
  });

  it('queues a second run behind the first with queue — S-82', async () => {
    const harness = triggerHarness();
    await harness.active(on('limits: { concurrency: queue }'));
    await harness.triggers.onFact(fact('e1'));

    expect((await harness.triggers.onFact(fact('e2')))[0]?.outcome.kind).toBe('created');
    expect([...harness.runs.runs.values()].map((run) => run.status)).toEqual(['queued', 'queued']);
  });

  it('drops the third of two an hour, counted, and refuses it by hand with a wait — S-83', async () => {
    const harness = triggerHarness();
    const id = await harness.active(on('limits: { maxRunsPerHour: 2, concurrency: queue }'));
    await harness.triggers.onFact(fact('e1'));
    await harness.triggers.onFact(fact('e2'));

    expect((await harness.triggers.onFact(fact('e3')))[0]?.outcome).toEqual({
      kind: 'discarded',
      reason: 'rate',
      limit: 2,
    });
    await expect(harness.manual.start(id, WORKFLOW_OWNER, {}, 'mobile')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'workflowRuns', limit: 2, retryAfterSeconds: 60 },
    });
  });

  it('stops a chain at its depth, and logs why — S-85', async () => {
    const harness = triggerHarness();
    await harness.active(on('limits: { maxDepth: 3, concurrency: queue }'));

    expect(
      (await harness.triggers.onFact(fact('d2', 2, WORKFLOW_OWNER, 'workflow')))[0]?.outcome.kind,
    ).toBe('created');
    expect(
      (await harness.triggers.onFact(fact('d3', 3, WORKFLOW_OWNER, 'workflow')))[0]?.outcome,
    ).toEqual({ kind: 'discarded', reason: 'depth', limit: 3 });
    expect([...harness.runs.runs.values()][0]?.depth).toBe(3);
  });

  it('holds the trigger while the switch is on, and a manual run with held — D-18, S-86', async () => {
    const harness = triggerHarness();
    const id = await harness.active(on());
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);

    expect((await harness.triggers.onFact(fact('e1')))[0]?.outcome).toEqual({ kind: 'held' });
    expect(await harness.manual.start(id, WORKFLOW_OWNER, {}, 'web')).toEqual({
      runId: null,
      held: true,
    });
    expect(harness.runs.runs.size).toBe(0);
    expect(await harness.workflows.heldCount(WORKFLOW_OWNER)).toBe(2);
  });

  it('creates one run of one event delivered twice — S-87', async () => {
    const harness = triggerHarness();
    await harness.active(on('limits: { concurrency: queue }'));
    await harness.triggers.onFact(fact('same'));

    expect((await harness.triggers.onFact(fact('same')))[0]?.outcome).toEqual({
      kind: 'discarded',
      reason: 'duplicate',
      limit: 1,
    });
    expect(harness.runs.runs.size).toBe(1);
  });

  it('gives two workflows matching one event a run each, and none to another person — S-88', async () => {
    const harness = triggerHarness();
    await harness.active(on());
    await harness.active(on());
    await harness.active(on(), 'auth|other');

    const outcomes = await harness.triggers.onFact(fact('e1'));
    expect(outcomes.map((outcome) => outcome.outcome.kind)).toEqual(['created', 'created']);
    expect(harness.runs.runs.size).toBe(2);
  });

  it('runs up to maxParallel at once and drops the next, counted; by hand, says the limit — S-252', async () => {
    const harness = triggerHarness();
    const id = await harness.active(on('limits: { concurrency: parallel, maxParallel: 2 }'));
    await harness.triggers.onFact(fact('e1'));
    await harness.triggers.onFact(fact('e2'));

    expect((await harness.triggers.onFact(fact('e3')))[0]?.outcome).toEqual({
      kind: 'discarded',
      reason: 'concurrency',
      limit: 2,
    });
    await expect(harness.manual.start(id, WORKFLOW_OWNER, {}, 'web')).rejects.toMatchObject({
      params: { maxParallel: 2 },
    });

    const [first] = [...harness.runs.runs.keys()];
    harness.runs.settle(first as string, 'succeeded');
    expect((await harness.triggers.onFact(fact('e4')))[0]?.outcome.kind).toBe('created');
  });

  it('behaves as skip with maxParallel 1 — S-253', async () => {
    const harness = triggerHarness();
    await harness.active(on('limits: { concurrency: parallel, maxParallel: 1 }'));
    await harness.triggers.onFact(fact('e1'));

    expect((await harness.triggers.onFact(fact('e2')))[0]?.outcome).toMatchObject({
      reason: 'concurrency',
      limit: 1,
    });
  });
});

describe('the queue of the global switch — plan 32, D-18', () => {
  it('drops the 21st held trigger, counted; by hand, says the limit — S-255', async () => {
    const harness = triggerHarness({ heldMax: 2 });
    const id = await harness.active(on());
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await harness.triggers.onFact(fact('e1'));
    await harness.triggers.onFact(fact('e2'));

    expect((await harness.triggers.onFact(fact('e3')))[0]?.outcome).toEqual({
      kind: 'discarded',
      reason: 'heldFull',
      limit: 2,
    });
    await expect(harness.manual.start(id, WORKFLOW_OWNER, {}, 'web')).rejects.toMatchObject({
      code: 'WORKFLOW_HELD_QUEUE_FULL',
      params: { max: 2 },
    });
  });

  it('drops a held trigger past its time, at the drain and by the sweep — S-255', async () => {
    const harness = triggerHarness({ heldTtlMs: -1 });
    await harness.active(on());
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await harness.triggers.onFact(fact('e1'));
    expect(await harness.held.sweep()).toBe(1);

    await harness.triggers.onFact(fact('e2'));
    await harness.definitions.setPaused(WORKFLOW_OWNER, false);
    expect(harness.runs.runs.size).toBe(0);
  });

  it('runs what waited in order, each through the admission again — S-256', async () => {
    const harness = triggerHarness();
    await harness.active(on());
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    for (const id of ['e1', 'e2', 'e3']) {
      await harness.triggers.onFact(fact(id));
    }

    const lifted = await harness.definitions.setPaused(WORKFLOW_OWNER, false);
    expect(lifted).toEqual({ paused: false, held: 0 });
    expect(harness.runs.runs.size).toBe(1);
    expect([...harness.runs.runs.values()][0]?.trigger['eventId']).toBe('e1');
    expect(harness.discarded.map((entry) => [entry.eventId, entry.reason])).toEqual([
      ['e2', 'concurrency'],
      ['e3', 'concurrency'],
    ]);
  });

  it('holds one event once, and lifting twice drains once — S-257', async () => {
    const harness = triggerHarness();
    await harness.active(on('limits: { concurrency: queue }'));
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await harness.triggers.onFact(fact('e1'));

    expect((await harness.triggers.onFact(fact('e1')))[0]?.outcome).toMatchObject({
      reason: 'duplicate',
    });
    await Promise.all([harness.held.drain(WORKFLOW_OWNER), harness.held.drain(WORKFLOW_OWNER)]);
    expect(harness.runs.runs.size).toBe(1);
  });

  it('puts an event that arrives during the drain after the held ones — S-258', async () => {
    const harness = triggerHarness();
    await harness.active(on('limits: { concurrency: queue }'));
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await harness.triggers.onFact(fact('held-1'));
    await harness.triggers.onFact(fact('held-2'));
    await harness.definitions.setPaused(WORKFLOW_OWNER, false);
    await harness.triggers.onFact(fact('live'));

    expect([...harness.runs.runs.values()].map((run) => run.trigger['eventId'])).toEqual([
      'held-1',
      'held-2',
      'live',
    ]);
  });

  it('drops the held triggers of a workflow turned off, and runs the rest with the version active then — S-259', async () => {
    const harness = triggerHarness();
    const off = await harness.active(on('limits: { concurrency: queue }'));
    const kept = await harness.active(on('limits: { concurrency: queue }'));
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await harness.triggers.onFact(fact('e1'));
    await harness.definitions.deactivate(off, WORKFLOW_OWNER);
    const saved = await harness.definitions.save(
      kept,
      WORKFLOW_OWNER,
      on('limits: { concurrency: queue }').replace('name: W', 'name: W2'),
      1,
    );
    await harness.definitions.activate(kept, WORKFLOW_OWNER, 2, saved.workflow.latest.contentHash);

    await harness.definitions.setPaused(WORKFLOW_OWNER, false);
    expect([...harness.runs.runs.values()].map((run) => [run.workflowId, run.version])).toEqual([
      [kept, 2],
    ]);
  });

  it('lets a held trigger of a workflow no longer on go, at the drain', async () => {
    const harness = triggerHarness();
    const id = await harness.active(on());
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await harness.triggers.onFact(fact('e1'));
    harness.index['byId'].delete(id);

    await harness.definitions.setPaused(WORKFLOW_OWNER, false);
    expect(harness.runs.runs.size).toBe(0);
  });
});

describe('a manual run — plan 32, B-17', () => {
  const FORM = triggered(
    'trigger: { on: manual }',
    'inputs:\n  spec: { type: path, label: Spec, required: true }\n  budget: { type: number, label: US$, default: 30 }\n  mode: { type: enum, label: Modo, options: [a, b] }\n  batches: { type: list, label: Lotes }\n  dry: { type: boolean, label: Seco }\nlimits: { maxCostUsd: "{{ inputs.budget }}" }',
  );

  it('creates the run with its inputs and the defaults, from where it was asked — S-77', async () => {
    const harness = triggerHarness();
    const id = await harness.active(FORM);

    const started = await harness.manual.start(
      id,
      WORKFLOW_OWNER,
      { spec: 'specs/', mode: 'a', batches: ['x'], dry: true },
      'mobile',
    );
    const run = harness.runs.runs.get(started.runId as string);
    expect(started.held).toBe(false);
    expect(run).toMatchObject({
      inputs: { spec: 'specs/', budget: 30, mode: 'a', batches: ['x'], dry: true },
      trigger: { on: 'manual', by: WORKFLOW_OWNER, from: 'mobile' },
      depth: 1,
      limits: { maxCostUsd: '30.00' },
    });
  });

  it('refuses an input missing, of the wrong type or undeclared, each in details — S-78', async () => {
    const harness = triggerHarness();
    const id = await harness.active(FORM);

    await expect(
      harness.manual.start(
        id,
        WORKFLOW_OWNER,
        { budget: 'muito', mode: 'z', batches: [1], dry: 'sim', extra: 1 },
        'web',
      ),
    ).rejects.toMatchObject({
      code: 'INVALID_INPUT',
      details: [
        { field: 'spec', rule: 'required' },
        { field: 'budget', rule: 'number' },
        { field: 'mode', rule: 'enum' },
        { field: 'batches', rule: 'list' },
        { field: 'dry', rule: 'boolean' },
        { field: 'extra', rule: 'unknown' },
      ],
    });
  });

  it('refuses a workflow that is not on, and one that is not the user’s — S-79', async () => {
    const harness = triggerHarness();
    const workflow = await harness.definitions.create(WORKFLOW_OWNER, FORM);

    await expect(
      harness.manual.start(workflow.id, WORKFLOW_OWNER, {}, 'web'),
    ).rejects.toMatchObject({ code: 'WORKFLOW_NOT_ACTIVE' });
    await expect(harness.manual.start(workflow.id, 'auth|other', {}, 'web')).rejects.toMatchObject({
      code: 'WORKFLOW_NOT_FOUND',
    });
  });
});

describe('the limits a run keeps — §6.9', () => {
  it('caps the workflow by the installation, and reads a cost from the inputs', () => {
    expect(
      effectiveLimits(
        { ...DEFAULT_LIMITS, maxDepth: 9, maxCostUsd: 500 },
        { ...CEILINGS, maxCostUsd: 100 },
        {},
      ),
    ).toMatchObject({
      maxDepth: 5,
      maxCostUsd: '100.00',
    });
    expect(checkedInputs([], {})).toEqual({});
  });

  it('has no limit of time nor of cost when neither the text nor the installation says one — S-260', () => {
    const open = { ...CEILINGS, timeoutMs: null, maxCostUsd: null };

    expect(effectiveLimits(DEFAULT_LIMITS, open, {})).toMatchObject({
      timeoutMs: null,
      maxCostUsd: null,
    });
    expect(
      effectiveLimits({ ...DEFAULT_LIMITS, timeoutMs: 60_000, maxCostUsd: 5 }, open, {}),
    ).toMatchObject({ timeoutMs: 60_000, maxCostUsd: '5.00' });
  });

  it('takes the ceiling of the installation when the text says nothing — S-261', () => {
    expect(
      effectiveLimits(DEFAULT_LIMITS, { ...CEILINGS, timeoutMs: 3_600_000, maxCostUsd: 20 }, {}),
    ).toMatchObject({ timeoutMs: 3_600_000, maxCostUsd: '20.00' });
  });

  it.each([[{}], [{ budget: '' }], [{ budget: '  ' }]])(
    'reads an input left empty as no limit of cost: %j — S-262',
    (inputs) => {
      const limits = { ...DEFAULT_LIMITS, maxCostUsd: '{{ inputs.budget }}' };

      expect(effectiveLimits(limits, CEILINGS, inputs)).toMatchObject({ maxCostUsd: null });
      expect(effectiveLimits(limits, CEILINGS, { budget: 7 })).toMatchObject({
        maxCostUsd: '7.00',
      });
    },
  );

  it.each(['x', '0', '-5', '12,50'])(
    'refuses a cost that is no amount, never reading it as no limit: %s — S-262',
    (budget) => {
      const limits = { ...DEFAULT_LIMITS, maxCostUsd: '{{ inputs.budget }}' };

      expect(() => effectiveLimits(limits, CEILINGS, { budget })).toThrow(
        expect.objectContaining({ details: [{ field: 'budget', rule: 'positive' }] }) as Error,
      );
    },
  );

  it('refuses a list of more batches than a loop runs — plan 34, S-23', () => {
    const list = {
      name: 'batches',
      type: 'list',
      label: 'Lotes',
      defaultValue: null,
      options: [],
      required: true,
      example: null,
    };
    const of = (count: number) =>
      Array.from({ length: count }, (_, index) => `lote ${String(index)}`);

    expect(checkedInputs([list], { batches: of(50) })).toEqual({ batches: of(50) });
    expect(checkedInputs([list], { batches: of(1) })).toEqual({ batches: of(1) });
    expect(() => checkedInputs([list], { batches: of(51) })).toThrow(WorkflowInputsInvalidError);
    try {
      checkedInputs([list], { batches: of(51) });
    } catch (error) {
      expect((error as WorkflowInputsInvalidError).details).toEqual([
        { field: 'batches', rule: 'maxItems' },
      ]);
    }
  });
});
