import { describe, expect, it } from 'vitest';

import {
  positionIn,
  positionOf,
  RunLimitReachedError,
  scopeOf,
  WorkflowActionRegistry,
  WorkflowRunWatchers,
} from '@application/workflow';
import type { ActionHandler, StoredRun } from '@application/workflow';
import type { WorkflowDefinition } from '@domain/workflow';

const handler = (action: string): ActionHandler => ({
  action,
  start: () => Promise.resolve({ kind: 'succeeded', output: null }),
});

describe('the registry of the actions — plan 32, B-19', () => {
  it('finds a handler by its action, and refuses a second one for the same action', () => {
    const registry = new WorkflowActionRegistry([handler('notify')]);
    registry.register(handler('wait'));

    expect(registry.handlerOf('notify')?.action).toBe('notify');
    expect(registry.handlerOf('nope')).toBeNull();
    expect(registry.actions()).toEqual(['notify', 'wait']);
    expect(() => registry.register(handler('wait'))).toThrow(/has a handler already/);
    expect(new RunLimitReachedError(3).limit).toBe(3);
  });
});

describe('the position and the scope of a run', () => {
  it('reads back the position it wrote, and nothing it did not', () => {
    const since = new Date('2026-12-07T10:00:00.000Z');
    expect(positionIn({ position: positionOf('a', 2, 3, since, 1) })).toEqual({
      step: 'a',
      seq: 2,
      attempt: 3,
      resumeFrom: 1,
      guidance: null,
      ignored: null,
    });
    // The guidance a remediation or the next batch carries (plan 34, B-16, B-17).
    expect(
      positionIn({ position: positionOf('a', 2, 1, since, null, 0, 'use WebP') }),
    ).toMatchObject({
      guidance: 'use WebP',
    });
    expect(positionIn({ position: { step: 'a', seq: 1 } })).toEqual({
      step: 'a',
      seq: 1,
      attempt: 1,
      resumeFrom: null,
      guidance: null,
      ignored: null,
    });
    // The error a person chose to go past (plan 37, D-17).
    expect(
      positionIn({ position: { step: 'a', seq: 1, ignored: 'deliveryFailed' } }),
    ).toMatchObject({ ignored: 'deliveryFailed' });
    expect(positionIn({ position: null })).toBeNull();
    expect(positionIn({ position: { step: 1 } })).toBeNull();
  });

  it('gives templates the inputs, the trigger, the steps, the run and the workflow', () => {
    const run = {
      id: 'r1',
      depth: 1,
      version: 2,
      inputs: { spec: 'x' },
      trigger: { on: 'manual' },
      steps: [],
      items: [],
    } as unknown as StoredRun;
    const scope = scopeOf(run, { name: 'W' } as WorkflowDefinition, new Date(0));
    expect(scope).toMatchObject({
      inputs: { spec: 'x' },
      trigger: { on: 'manual' },
      steps: {},
      run: { id: 'r1', depth: 1 },
      workflow: { name: 'W', version: 2 },
      now: '1970-01-01T00:00:00.000Z',
    });
  });
});

describe('the output of a step, as templates read it — plan 32, B-45 (§6.1)', () => {
  const scoped = (steps: readonly Record<string, unknown>[]) =>
    scopeOf(
      {
        id: 'r1',
        depth: 0,
        version: 1,
        inputs: {},
        trigger: { on: 'manual' },
        steps,
        items: [],
      } as never,
      { name: 'W' } as WorkflowDefinition,
      new Date(0),
    ).steps as Record<string, { output: Record<string, unknown> }>;

  it('gives the fields of a structured output under their own names, beside the rest', () => {
    const steps = scoped([
      {
        step: 'review',
        status: 'succeeded',
        output: { text: 'done', structured: { verdict: 'approved', text: 'mine' }, costUsd: '1' },
      },
    ]);

    expect(steps['review']?.output).toEqual({
      text: 'mine',
      structured: { verdict: 'approved', text: 'mine' },
      costUsd: '1',
      verdict: 'approved',
    });
  });

  it('leaves an output with no structured object as it is, and none as empty', () => {
    const steps = scoped([
      { step: 'tell', status: 'succeeded', output: { delivered: ['center'] } },
      { step: 'free', status: 'succeeded', output: { text: 't', structured: null } },
      { step: 'list', status: 'succeeded', output: { structured: ['a'] } },
      { step: 'wait', status: 'succeeded', output: null },
    ]);

    expect(steps['tell']?.output).toEqual({ delivered: ['center'] });
    expect(steps['free']?.output).toEqual({ text: 't', structured: null });
    expect(steps['list']?.output).toEqual({ structured: ['a'] });
    expect(steps['wait']?.output).toEqual({});
  });
});

describe('the screens watching runs — plan 32, B-24, S-121', () => {
  it('knows who watches one run or all of theirs, until they stop or go', () => {
    const watchers = new WorkflowRunWatchers();
    watchers.watch('c1', 'w1', 'u1', 'r1');
    watchers.watch('c2', 'w2', 'u2', null);

    expect(watchers.isWatching('u1', 'r1')).toBe(true);
    expect(watchers.isWatching('u1', 'r2')).toBe(false);
    expect(watchers.isWatching('u2', 'anything')).toBe(true);
    expect(watchers.isWatching('u3', 'r1')).toBe(false);
    expect(watchers.watchesOf('u2', 'r9')).toEqual([
      { connectionId: 'c2', watchId: 'w2', userId: 'u2', runId: null },
    ]);
    expect(watchers.size).toBe(2);

    watchers.watch('c1', 'w3', 'u1', 'r2');
    expect(watchers.countOf('c1')).toBe(2);
    expect(watchers.unwatch('c1', 'w1')).toBe(true);
    expect(watchers.unwatch('c1', 'w1')).toBe(false);
    expect(watchers.isWatching('u1', 'r1')).toBe(false);
    expect(watchers.isWatching('u1', 'r2')).toBe(true);
    expect(watchers.unwatch('c1', 'w3')).toBe(true);
    expect(watchers.countOf('c1')).toBe(0);
    expect(watchers.unwatch('c9', 'w3')).toBe(false);
    expect(watchers.drop('c2')).toBe(1);
    expect(watchers.drop('c2')).toBe(0);
    expect(watchers.size).toBe(0);
  });
});
