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
    });
    expect(positionIn({ position: { step: 'a', seq: 1 } })).toEqual({
      step: 'a',
      seq: 1,
      attempt: 1,
      resumeFrom: null,
    });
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

describe('the screens watching runs — plan 32, B-24, S-121', () => {
  it('knows who watches one run or all of theirs, until they stop or go', () => {
    const watchers = new WorkflowRunWatchers();
    watchers.watch('c1', 'u1', 'r1');
    watchers.watch('c1', 'u1', 'r1');
    watchers.watch('c2', 'u2', null);

    expect(watchers.isWatching('u1', 'r1')).toBe(true);
    expect(watchers.isWatching('u1', 'r2')).toBe(false);
    expect(watchers.isWatching('u2', 'anything')).toBe(true);
    expect(watchers.isWatching('u3', 'r1')).toBe(false);
    expect(watchers.size).toBe(2);

    watchers.watch('c1', 'u1', 'r2');
    watchers.unwatch('c1', 'r1');
    expect(watchers.isWatching('u1', 'r1')).toBe(false);
    expect(watchers.isWatching('u1', 'r2')).toBe(true);
    watchers.unwatch('c1', 'r2');
    watchers.unwatch('c9', 'r2');
    watchers.drop('c2');
    expect(watchers.size).toBe(0);
  });
});
