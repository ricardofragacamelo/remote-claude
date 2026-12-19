import { describe, expect, it } from 'vitest';

import { divergenceOf, freeName, previousOf, WorkflowStepStats } from '@application/workflow';
import type {
  StepStatsRow,
  WorkflowDefinitions,
  WorkflowStepStatsSource,
} from '@application/workflow';
import { dryRunChoiceSchema } from '@adapter/inbound/http/workflow/workflow.dto';

describe('where a test case left its way — plan 42, B-05', () => {
  it('is nowhere when the ways are the same', () => {
    expect(divergenceOf(['a', 'b'], ['a', 'b'])).toBeNull();
  });

  it('is the first place they part, past the end of either', () => {
    expect(divergenceOf(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual({
      index: 1,
      expected: 'b',
      actual: 'x',
    });
    expect(divergenceOf(['a'], ['a', 'b'])).toEqual({ index: 1, expected: null, actual: 'b' });
    expect(divergenceOf(['a', 'b'], ['a'])).toEqual({ index: 1, expected: 'b', actual: null });
  });
});

describe('a name another case has — plan 42, S-40', () => {
  it('is kept when free, and suffixed in turn when taken', () => {
    expect(freeName('happy', new Set())).toBe('happy');
    expect(freeName('happy', new Set(['happy']))).toBe('happy (2)');
    expect(freeName('happy', new Set(['happy', 'happy (2)']))).toBe('happy (3)');
  });

  it('cuts a long name to fit 80 characters with its suffix', () => {
    const long = 'x'.repeat(80);
    const free = freeName(long, new Set([long]));

    expect(free).toHaveLength(80);
    expect(free.endsWith(' (2)')).toBe(true);
  });
});

describe('the version on before the one on now — plan 42, D-08', () => {
  const period = (version: number) => ({
    version,
    activatedAt: new Date(0),
    deactivatedAt: null,
    reason: null,
  });

  it('is the newest period of another version', () => {
    expect(previousOf([period(4), period(3), period(2)], 4)).toBe(3);
    expect(previousOf([period(3), period(3), period(2)], 3)).toBe(2);
  });

  it('is none with nothing on, and with no other version ever on — S-55', () => {
    expect(previousOf([period(4), period(3)], null)).toBeNull();
    expect(previousOf([period(4)], 4)).toBeNull();
  });
});

describe('the statistics put together by step — plan 42, B-07', () => {
  const numbers = {
    runs: 1,
    failures: 0,
    avgDurationMs: 10,
    p90DurationMs: 10,
    avgCost: '0.1',
    costStdDev: '0',
    p90Cost: '0.1',
  };
  const row = (step: string, agent: StepStatsRow['agent']): StepStatsRow => ({
    step,
    agent,
    ...numbers,
    lastFailure: null,
  });
  const definitions = (active: number | null) =>
    ({
      read: () => Promise.resolve({ active: active === null ? null : { version: active } }),
    }) as unknown as WorkflowDefinitions;

  it('gathers each step with its agents, and asks for the active version and one trigger', async () => {
    const asked: unknown[] = [];
    const source: WorkflowStepStatsSource = {
      of: (_id, query) => {
        asked.push(query);
        return Promise.resolve({
          counted: 2,
          costUnit: 'usd',
          rows: [
            row('a', null),
            row('a', { engine: 'claude', model: 'opus', effort: null }),
            row('b', { engine: 'claude', model: 'opus', effort: null }),
          ],
        });
      },
    };
    const stats = await new WorkflowStepStats(definitions(3), source).of('w', 'u', {
      runs: 5,
      version: 'active',
      trigger: 'schedule',
    });

    expect(asked).toEqual([{ runs: 5, version: 3, trigger: 'schedule' }]);
    expect(stats.runs).toBe(2);
    // A step with no row of every agent together is not one the source answered for.
    expect(stats.steps.map((step) => [step.step, step.agents.length])).toEqual([['a', 1]]);
  });

  it('answers nothing for the active version when none is on, and every one when all', async () => {
    const asked: unknown[] = [];
    const source: WorkflowStepStatsSource = {
      of: (_id, query) => {
        asked.push(query);
        return Promise.resolve({ counted: 0, costUnit: 'usd', rows: [] });
      },
    };
    const none = await new WorkflowStepStats(definitions(null), source).of('w', 'u', {
      runs: 20,
      version: 'active',
      trigger: 'all',
    });
    expect(none).toEqual({ runs: 0, costUnit: 'usd', steps: [] });
    expect(asked).toEqual([]);

    await new WorkflowStepStats(definitions(null), source).of('w', 'u', {
      runs: 20,
      version: 'all',
      trigger: 'all',
    });
    expect(asked).toEqual([{ runs: 20, version: null, trigger: null }]);
  });
});

describe('an answer of an earlier dry-run — plan 42, D-02', () => {
  it('is a branch or a value, never both nor neither', () => {
    expect(dryRunChoiceSchema.safeParse({ key: 'k', branch: 1 }).success).toBe(true);
    expect(dryRunChoiceSchema.safeParse({ key: 'k', value: 'true' }).success).toBe(true);
    expect(dryRunChoiceSchema.safeParse({ key: 'k', branch: 1, value: 'x' }).success).toBe(false);
    expect(dryRunChoiceSchema.safeParse({ key: 'k' }).success).toBe(false);
  });
});
