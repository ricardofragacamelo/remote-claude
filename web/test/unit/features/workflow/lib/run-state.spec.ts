import { describe, expect, it } from 'vitest';

import {
  ACTIVE_STATUSES,
  activeFirst,
  controlsOf,
  durationText,
  withStep,
} from '@/features/workflow/lib/run-state';
import { aRunSummary, aStep } from '../../../../support/workflow-unit';

describe('the controls of a run, by its state — S-203', () => {
  it.each([
    ['running', ['pause', 'stop', 'abort']],
    ['waiting', ['pause', 'stop', 'abort']],
    ['paused', ['resume', 'stop', 'abort']],
    ['queued', ['stop']],
    ['failed', ['stop']],
    ['interrupted', ['stop']],
    ['stopped', ['continue']],
    ['succeeded', []],
    ['galaxy', []],
  ])('a %s run offers %j', (status, controls) => {
    expect(controlsOf({ status, position: null })).toEqual(controls);
  });

  it('offers resume in place of pause while a pause waits for the safe point', () => {
    const position = {
      step: 'a',
      seq: 1,
      item: null,
      attempt: 1,
      since: '2026-12-01T10:00:00.000Z',
      hold: { kind: 'pause', by: 'person' },
    } as const;

    expect(controlsOf({ status: 'running', position })).toEqual(['resume', 'stop', 'abort']);
    expect(
      controlsOf({
        status: 'running',
        position: { ...position, hold: { kind: 'stop', by: 'person' } },
      }),
    ).toEqual(['pause', 'stop', 'abort']);
    expect(controlsOf({ status: 'running', position: { ...position, hold: null } })).toEqual([
      'pause',
      'stop',
      'abort',
    ]);
  });
});

describe('the runs in order — S-197', () => {
  it('puts the active ones first, then the newest, and leaves the input alone', () => {
    const runs = [
      aRunSummary('old-done', { status: 'succeeded', startedAt: '2026-12-01T08:00:00.000Z' }),
      aRunSummary('new-done', { status: 'failed', startedAt: '2026-12-01T12:00:00.000Z' }),
      aRunSummary('old-live', { status: 'paused', startedAt: '2026-12-01T07:00:00.000Z' }),
      aRunSummary('unstarted', { status: 'queued', startedAt: null }),
      aRunSummary('new-live', { status: 'running', startedAt: '2026-12-01T11:00:00.000Z' }),
    ];

    expect(activeFirst(runs).map((run) => run.id)).toEqual([
      'new-live',
      'old-live',
      'unstarted',
      'new-done',
      'old-done',
    ]);
    expect(runs[0]?.id).toBe('old-done');
  });

  it('orders two unstarted runs as equals, and knows every active state', () => {
    const a = aRunSummary('a', { status: 'queued', startedAt: null });
    const b = aRunSummary('b', { status: 'queued', startedAt: null });

    expect(activeFirst([a, b]).map((run) => run.id)).toEqual(['a', 'b']);
    expect(activeFirst([])).toEqual([]);
    expect([...ACTIVE_STATUSES].sort()).toEqual([
      'interrupted',
      'paused',
      'queued',
      'running',
      'waiting',
    ]);
  });
});

describe('a step in its place — S-186', () => {
  it('replaces the same seq, adds a new one in order, and never mutates the timeline', () => {
    const steps = [aStep(1), aStep(3)];

    expect(withStep(steps, aStep(3, { status: 'succeeded' }))).toEqual([
      aStep(1),
      aStep(3, { status: 'succeeded' }),
    ]);
    expect(withStep(steps, aStep(2)).map((step) => step.seq)).toEqual([1, 2, 3]);
    expect(withStep([], aStep(1))).toEqual([aStep(1)]);
    expect(steps.map((step) => step.seq)).toEqual([1, 3]);
  });

  it('applies the same step twice to the same result — idempotent', () => {
    const once = withStep([aStep(1)], aStep(2));

    expect(withStep(once, aStep(2))).toEqual(once);
  });
});

describe('how long a run took', () => {
  it.each([
    [null, ''],
    [0, '0s'],
    [499, '0s'],
    [12_000, '12s'],
    [59_499, '59s'],
    [59_500, '1m 00s'],
    [185_000, '3m 05s'],
    [3_599_000, '59m 59s'],
    [3_600_000, '1h 00m'],
    [3_720_000, '1h 02m'],
    [90_000_000, '25h 00m'],
  ])('%s ms reads %j', (ms, text) => {
    expect(durationText(ms)).toBe(text);
  });
});
