import { describe, expect, it } from 'vitest';

import {
  addCost,
  assertRunMove,
  assertStepMove,
  canMoveRun,
  closedError,
  DEFAULT_REMEDIATIONS,
  fallbackOf,
  IllegalTransitionError,
  nextOf,
  offeredRemediations,
  PLAN_32_REMEDIATIONS,
  reached,
  RUN_ERROR_KINDS,
  RUN_STATUSES,
  RUN_TRANSITIONS,
  runError,
  runErrorOf,
  STEP_TRANSITIONS,
} from '@domain/workflow';
import type { WorkflowStep } from '@domain/workflow';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';

const CONTEXT = { available: PLAN_32_REMEDIATIONS, allowed: null, canResume: true };

function step(next: WorkflowStep['next']): WorkflowStep {
  return {
    name: 'a',
    action: 'notify',
    fields: {},
    next,
    timeoutMs: null,
    maxVisits: 1,
    maxVisitsSaid: false,
    onError: 'fail',
    onExhausted: 'fail',
    notes: null,
    remediations: null,
    children: null,
    path: ['steps', 'a'],
  };
}

describe('the state machine of a run — plan 32, B-19', () => {
  it('allows the moves of §8.3: nothing out of succeeded, and a stopped run only continued', () => {
    expect(canMoveRun('queued', 'running')).toBe(true);
    expect(canMoveRun('failed', 'running')).toBe(true);
    expect(canMoveRun('waiting', 'succeeded')).toBe(true);
    expect(RUN_TRANSITIONS.succeeded).toEqual([]);
    // Plan 32, B-29, S-147: `continue` takes a stopped run up where it stopped.
    expect(RUN_TRANSITIONS.stopped).toEqual(['running']);
    expect(Object.keys(RUN_TRANSITIONS).sort()).toEqual([...RUN_STATUSES].sort());
  });

  it('throws on a move out of the table — a bug of the engine, never of a person', () => {
    expect(assertRunMove('queued', 'running')).toBe('running');
    expect(() => assertRunMove('succeeded', 'running')).toThrow(IllegalTransitionError);
    expect(() => assertRunMove('queued', 'waiting')).toThrow(
      /run cannot go from queued to waiting/,
    );
    expect(assertStepMove('running', 'succeeded')).toBe('succeeded');
    expect(() => assertStepMove('succeeded', 'running')).toThrow(IllegalTransitionError);
    expect(STEP_TRANSITIONS.pending).toContain('skipped');
    expect(new IllegalTransitionError('step', 'a', 'b')).toMatchObject({
      subject: 'step',
      name: 'IllegalTransitionError',
    });
  });
});

describe('the errors of a run and their remediations — plan 32, B-23', () => {
  it('has a default for every kind of the catalogue, and stop always last — S-111', () => {
    for (const kind of RUN_ERROR_KINDS) {
      const offered = offeredRemediations(kind, CONTEXT);
      expect(DEFAULT_REMEDIATIONS[kind].length).toBeGreaterThan(0);
      expect(offered.at(-1)).toBe('stop');
      expect(offered.every((verb) => PLAN_32_REMEDIATIONS.includes(verb as never))).toBe(true);
    }
  });

  it('narrows by what the step allows and by whether the conversation resumes — S-109', () => {
    expect(offeredRemediations('interrupted', CONTEXT)).toEqual([
      'resumeConversation',
      'retry',
      'stop',
    ]);
    expect(offeredRemediations('interrupted', { ...CONTEXT, canResume: false })).toEqual([
      'retry',
      'stop',
    ]);
    expect(offeredRemediations('interrupted', { ...CONTEXT, allowed: ['stop'] })).toEqual(['stop']);
    expect(offeredRemediations('permissionDenied', CONTEXT)).toEqual(['stop']);
  });

  it('takes "skip the batch" away from a step outside every batch — plan 34, D-98', () => {
    const work = {
      available: ['retry', 'retryWithGuidance', 'skipItem'],
      allowed: null,
      canResume: false,
    };

    expect(offeredRemediations('invalidOutput', { ...work, inBatch: false })).toEqual([
      'retry',
      'retryWithGuidance',
      'stop',
    ]);
    expect(offeredRemediations('invalidOutput', { ...work, inBatch: true })).toEqual([
      'retry',
      'retryWithGuidance',
      'skipItem',
      'stop',
    ]);
  });

  it('builds the error with its key, and reads it back from what the timeline keeps', () => {
    const error = runError({ kind: 'timeout', params: { timeout: 1 } }, CONTEXT);
    expect(error).toEqual({
      kind: 'timeout',
      messageKey: 'workflow.runError.timeout',
      params: { timeout: 1 },
      details: null,
      log: null,
      diagnosis: null,
      remediations: ['retry', 'stop'],
      open: true,
    });
    expect(closedError(error).open).toBe(false);
    expect(runErrorOf({ ...error })).toEqual(error);
    expect(runErrorOf(null)).toBeNull();
    expect(runErrorOf({ kind: 'x' })).toBeNull();
    expect(runError({ kind: 'noCapacity' }, CONTEXT).params).toEqual({});
  });
});

describe('where a run goes after a step — plan 32, B-08, B-19', () => {
  const matcher = new Re2PatternMatcher();

  it('takes the one target, or the first branch that holds, or the otherwise', () => {
    expect(nextOf(step({ kind: 'target', target: { kind: 'end' } }), {}, matcher).target).toEqual({
      kind: 'end',
    });
    const branches = step({
      kind: 'branches',
      branches: [
        { when: { 'inputs.x': { equals: 1 } }, target: { kind: 'step', step: 'one' } },
        { when: null, target: { kind: 'step', step: 'other' } },
      ],
    });
    expect(nextOf(branches, { inputs: { x: 1 } }, matcher).target).toEqual({
      kind: 'step',
      step: 'one',
    });
    expect(nextOf(branches, { inputs: { x: 2 } }, matcher).target).toEqual({
      kind: 'step',
      step: 'other',
    });
  });

  it('ends when no branch holds and there is no otherwise, with the notes of what it read', () => {
    const only = step({
      kind: 'branches',
      branches: [
        { when: { 'inputs.missing': { equals: 1 } }, target: { kind: 'step', step: 'x' } },
      ],
    });
    const resolution = nextOf(only, { inputs: {} }, matcher);
    expect(resolution.target).toEqual({ kind: 'end' });
    expect(resolution.notes.length).toBeGreaterThan(0);
  });

  it('decides a fallback: fail, go on to the next, or go to a step', () => {
    const next = () => ({ kind: 'end' }) as const;
    expect(fallbackOf('fail', next)).toEqual({ kind: 'fail' });
    expect(fallbackOf('continue', next)).toEqual({ kind: 'go', target: { kind: 'end' } });
    expect(fallbackOf({ kind: 'step', step: 'b' }, next)).toEqual({
      kind: 'go',
      target: { kind: 'step', step: 'b' },
    });
  });
});

describe('the cost of a run — plan 32, B-21', () => {
  it('adds decimal strings exactly, without floats', () => {
    expect(addCost('0.1', '0.2')).toBe('0.300000000');
    expect(addCost(null, null)).toBe('0.000000000');
    expect(addCost('1.123456789', '.000000001')).toBe('1.123456790');
    expect(addCost('-0.5', '0.2')).toBe('-0.300000000');
    expect(addCost('nonsense', '2')).toBe('2.000000000');
  });

  it('says whether an amount reached a fraction of a limit — none without a limit', () => {
    expect(reached('0.8', 1, 0.8)).toBe(true);
    expect(reached('0.799999999', 1, 0.8)).toBe(false);
    expect(reached('1', 1, 1)).toBe(true);
    expect(reached('5', 0, 1)).toBe(false);
    expect(reached('5', Number.NaN, 1)).toBe(false);
  });
});
