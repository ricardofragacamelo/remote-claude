import { describe, expect, it } from 'vitest';
import type { WorkflowStepNumbers, WorkflowStepStatsPayload } from '@remote-claude/contracts';

import {
  estimateCost,
  failureBand,
  failureRate,
} from '@/features/workflow-editor/lib/cost-estimate';
import { failureMarks } from '@/features/workflow-editor/lib/failure-marks';
import type { MarkWords } from '@/features/workflow-editor/lib/failure-marks';
import { readsAsYaml, sessionAgentLines } from '@/features/workflow-editor/lib/session-agents';
import type { AgentDirectory } from '@/features/workflow-editor/lib/session-agents';
import {
  GANTT_ROWS,
  ganttRows,
  spanOf,
  zoomed,
  ZOOM_MAX,
  ZOOM_MIN,
} from '@/features/workflow/lib/run-gantt';
import { sensitiveLines } from '@/features/workflow/lib/sensitive';
import { translator } from '../../../support/render';
import { aRun, aRunStep } from '../../../support/workflow-runs';

const t = translator('en');
const WORDS: MarkWords = { t: t as unknown as MarkWords['t'], language: 'en' };

const AT = Date.parse('2026-12-19T10:00:00.000Z');
const at = (seconds: number) => new Date(AT + seconds * 1_000).toISOString();

describe('the rows of the timeline of a run — plan 42, B-22', () => {
  it('draws a bar per step from its start to its end, the wait apart — S-120, S-121', () => {
    const run = aRun('r1', {
      status: 'succeeded',
      startedAt: at(0),
      finishedAt: at(10),
      steps: [
        aRunStep(1, { step: 'a', startedAt: at(0), finishedAt: at(2) }),
        aRunStep(2, {
          step: 'ask',
          status: 'waiting',
          waitingFor: 'decision',
          startedAt: at(2),
          finishedAt: null,
        }),
        aRunStep(3, { step: 'never', startedAt: null }),
      ],
    });
    const rows = ganttRows(run, AT + 99_000);

    expect(rows.map((row) => [row.step, row.from, row.to, row.waiting])).toEqual([
      ['a', 0, 2_000, false],
      ['ask', 2_000, 10_000, true],
    ]);
    expect(spanOf(rows)).toBe(10_000);
  });

  it('grows the bar of a step in course with the clock, and stops a stopped one at the stop — S-124, S-125', () => {
    const running = aRun('r1', {
      status: 'running',
      startedAt: at(0),
      steps: [aRunStep(1, { status: 'running', startedAt: at(1), finishedAt: null })],
    });
    expect(ganttRows(running, AT + 5_000)[0]?.to).toBe(5_000);
    expect(ganttRows(running, AT + 7_000)[0]?.to).toBe(7_000);
    const stopped = { ...running, status: 'stopped', finishedAt: at(3) } as typeof running;
    expect(ganttRows(stopped, AT + 60_000)[0]?.to).toBe(3_000);
  });

  it('shows 200 rows one by one, and gathers the batches of 201 by step — S-122, S-123', () => {
    const batch = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        aRunStep(index + 1, {
          step: 'work',
          item: { index, value: `item ${String(index)}` },
          status: index === 5 ? 'failed' : 'succeeded',
          startedAt: at(index),
          finishedAt: at(index + 1),
        }),
      );
    const exact = aRun('r1', { startedAt: at(0), steps: batch(GANTT_ROWS) });
    expect(ganttRows(exact, AT)).toHaveLength(GANTT_ROWS);

    const over = aRun('r1', {
      startedAt: at(0),
      steps: [
        aRunStep(999, { step: 'alone', startedAt: at(0), finishedAt: at(1) }),
        ...batch(GANTT_ROWS),
      ],
    });
    const closed = ganttRows(over, AT);
    expect(closed.map((row) => [row.step, row.group, row.count, row.status])).toEqual([
      ['alone', null, 1, 'succeeded'],
      ['work', 'closed', GANTT_ROWS, 'failed'],
    ]);
    expect(closed[1]).toMatchObject({ from: 0, to: GANTT_ROWS * 1_000 });
    expect(ganttRows(over, AT, new Set(['work']))).toHaveLength(GANTT_ROWS + 2);
  });

  it('names a batch with no label by its place, and keeps the zoom in its limits — S-127', () => {
    const run = aRun('r1', {
      startedAt: at(0),
      steps: [aRunStep(1, { item: { index: 2, value: '' }, startedAt: at(0), finishedAt: at(1) })],
    });
    expect(ganttRows(run, AT)[0]?.item).toBe('3');
    expect(zoomed(ZOOM_MIN, 0.5)).toBe(ZOOM_MIN);
    expect(zoomed(ZOOM_MAX, 2)).toBe(ZOOM_MAX);
    expect(zoomed(2, 2)).toBe(4);
    expect(spanOf([])).toBe(1_000);
  });
});

const NUMBERS: WorkflowStepNumbers = {
  runs: 10,
  failures: 2,
  avgDurationMs: 3_200,
  p90DurationMs: 5_000,
  avgCost: '0.100000000',
  costStdDev: '0.020000000',
  p90Cost: '0.150000000',
};

const STATS: WorkflowStepStatsPayload = {
  runs: 10,
  costUnit: 'usd',
  steps: [
    {
      step: 'work',
      numbers: NUMBERS,
      lastFailure: { code: 'sessionFailed', at: '2026-12-19T10:00:00.000Z' },
      agents: [
        {
          engine: 'claude',
          model: 'opus',
          effort: 'high',
          numbers: { ...NUMBERS, avgCost: '0.200000000' },
        },
        { engine: 'claude', model: 'sonnet', effort: null, numbers: NUMBERS },
      ],
    },
    {
      step: 'tell',
      numbers: { ...NUMBERS, failures: 0, avgCost: null, costStdDev: null, p90Cost: null },
      lastFailure: null,
      agents: [],
    },
    {
      step: 'cheap',
      numbers: { ...NUMBERS, failures: 0, costStdDev: '0.5', p90Cost: null },
      lastFailure: null,
      agents: [],
    },
  ],
};

describe('the estimate of the cost of a run — plan 42, B-17, D-07', () => {
  it('sums the steps of the way from the mean less the deviation to the 90th percentile — S-103, S-106', () => {
    const estimate = estimateCost(['work', 'work', 'work'], STATS, () => null);

    expect(estimate?.min).toBeCloseTo(0.24);
    expect(estimate?.max).toBeCloseTo(0.45);
    expect(estimate).toMatchObject({ unit: 'usd', runs: 10, missing: 0, counted: 3 });
  });

  it('counts the steps with no history, and nothing below zero nor a max under the min — S-104', () => {
    const estimate = estimateCost(['tell', 'ghost', 'cheap'], STATS, () => null);

    expect(estimate).toMatchObject({ missing: 2, counted: 1, min: 0 });
    expect(estimate?.max).toBeCloseTo(0.1);
  });

  it('reads each session by the agent it would use today, missing one with no history for it — S-136', () => {
    const opus = { engine: 'claude', model: 'opus', effort: 'high' };
    expect(estimateCost(['work'], STATS, () => opus)?.min).toBeCloseTo(0.18);
    expect(estimateCost(['work'], STATS, () => ({ ...opus, model: 'haiku' }))?.missing).toBe(1);
  });

  it('makes none with no finished run — S-105', () => {
    expect(estimateCost(['work'], { runs: 0, costUnit: 'usd', steps: [] }, () => null)).toBeNull();
  });

  it('bands the failures at 10 % and 30 % — S-100', () => {
    expect(failureBand(0)).toBe('low');
    expect(failureBand(0.1)).toBe('low');
    expect(failureBand(0.101)).toBe('medium');
    expect(failureBand(0.3)).toBe('medium');
    expect(failureBand(0.301)).toBe('high');
    expect(failureBand(null)).toBe('none');
    expect(failureRate({ ...NUMBERS, runs: 0 })).toBeNull();
    expect(failureRate(NUMBERS)).toBe(0.2);
  });
});

describe('the marks of "where it fails most" — plan 42, B-16', () => {
  it('marks each step by its band and numbers, one with no history neutral — S-99, S-101', () => {
    const marks = failureMarks(['work', 'tell', 'new'], STATS, WORDS);

    expect(marks.get('work')).toMatchObject({
      band: 'medium',
      text: expect.stringContaining('20%'),
    });
    expect(marks.get('work')?.tip).toContain(
      t('workflowEditor.failures.last', {
        code: 'sessionFailed',
        at: new Date('2026-12-19T10:00:00.000Z').toLocaleString('en'),
      }),
    );
    expect(marks.get('work')?.tip.split('\n')).toHaveLength(3);
    expect(marks.get('tell')?.text).toContain('—');
    expect(marks.get('tell')?.tip).toBe(t('workflowEditor.failures.noFailure'));
    expect(marks.get('new')).toEqual({
      band: 'none',
      text: t('workflowEditor.failures.noData'),
      tip: '',
    });
  });

  it('says an agent nobody knew, and the cost in another unit', () => {
    const other: WorkflowStepStatsPayload = {
      ...STATS,
      costUnit: 'credits',
      steps: [
        {
          ...STATS.steps[0]!,
          agents: [
            { engine: null, model: null, effort: null, numbers: NUMBERS },
            {
              engine: 'x',
              model: null,
              effort: null,
              numbers: { ...NUMBERS, avgDurationMs: null },
            },
          ],
        },
      ],
    };
    const mark = failureMarks(['work'], other, WORDS).get('work');
    expect(mark?.text).toContain('credits');
    expect(mark?.tip).toContain(t('workflowEditor.failures.unknownAgent'));
  });
});

describe('the marks of a step never run — plan 42, B-16', () => {
  it('says no rate and no duration for a step the history lists with no run — S-101', () => {
    const never: WorkflowStepStatsPayload = {
      ...STATS,
      steps: [
        {
          step: 'idle',
          numbers: { ...NUMBERS, runs: 0, failures: 0, avgDurationMs: null },
          lastFailure: null,
          agents: [],
        },
      ],
    };
    const mark = failureMarks(['idle'], never, WORDS).get('idle');

    expect(mark?.band).toBe('none');
    expect(mark?.text).toContain('0%');
    expect(mark?.text).toContain('—');
  });
});

const DIRECTORY: AgentDirectory = {
  fallbackEngine: 'claude',
  nameOf: (engine) => (engine === null ? null : engine.toUpperCase()),
  defaultsOf: (engine) => (engine === 'claude' ? { engine, model: 'opus', effort: 'high' } : null),
};

describe('the agents of the sessions — plan 42, B-18, D-16', () => {
  it('says the agent, the model and the effort of each session and responder, the default filled — S-137', () => {
    const text = `name: W
model: sonnet
steps:
  plan:
    action: session.start
    effort: low
  other:
    action: session.start
    engine: codex
  each:
    action: foreach
    steps:
      inner: { action: session.start }
  tell: { action: notify }
responders:
  architect: { engine: claude, model: haiku }
  reviewer: 3
`;
    const lines = sessionAgentLines(text, DIRECTORY);

    expect(
      lines.map((line) => [
        line.role,
        line.name,
        line.engine,
        line.engineName,
        line.model,
        line.effort,
        line.defaulted,
        line.line,
      ]),
    ).toEqual([
      ['session', 'plan', 'claude', 'CLAUDE', 'sonnet', 'low', false, 4],
      ['session', 'other', 'codex', 'CODEX', null, null, true, 7],
      ['session', 'inner', 'claude', 'CLAUDE', 'sonnet', 'high', true, 13],
      ['responder', 'architect', 'claude', 'CLAUDE', 'haiku', 'high', true, 16],
    ]);
  });

  it('reads nothing of a text that is no map, and says whether it reads as YAML', () => {
    expect(sessionAgentLines('- a', DIRECTORY)).toEqual([]);
    expect(sessionAgentLines('steps: 3', DIRECTORY)).toEqual([]);
    expect(readsAsYaml('a: 1')).toBe(true);
    expect(readsAsYaml('a: [1')).toBe(false);
  });
});

describe('the lines a reviewer sees of plan 37 — plan 42, D-17', () => {
  it('names the email, the webhook, the content that leaves and the schedule — S-149', () => {
    const text = `trigger: { on: schedule, cron: '0 9 * * *' }
steps:
  mail:
    action: email.send
    to: me
  hook:
    action: webhook.call
    url: https://ci.example.com/x
    includeContent: true
`;
    expect(sensitiveLines(text).map((line) => line.kind)).toEqual([
      'schedule',
      'mail',
      'mail',
      'webhook',
      'webhook',
      'content',
    ]);
  });
});
