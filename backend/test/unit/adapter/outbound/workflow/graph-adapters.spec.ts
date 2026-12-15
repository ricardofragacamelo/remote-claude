import { describe, expect, it } from 'vitest';

import { GraphPlacement } from '@application/workflow';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import { LoggingGraphObserver } from '@adapter/outbound/workflow/workflow-observers';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

describe('the adapters of the drawing — plan 36, B-05, B-06', () => {
  it('logs a layout at debug, and a grid at warn — never the text (S-24)', () => {
    const log = new RecordingLogger();
    const observer = new LoggingGraphObserver(log.logger);
    observer.laidOut(5, 4, 12, false, { direction: 'right', notes: 2 });
    observer.degraded(5, 2_500, 'late');

    expect(
      log.withOp('workflow.graph').map((line) => [line.level, line['reason'] ?? null]),
    ).toEqual([
      ['debug', null],
      ['warn', 'late'],
    ]);
  });

  it('logs the direction and how many notes, never what a note says — plan 40, S-17', () => {
    const log = new RecordingLogger();
    new LoggingGraphObserver(log.logger).laidOut(5, 4, 12, false, { direction: 'right', notes: 2 });

    const [line] = log.withOp('workflow.graph');
    expect(line?.['direction']).toBe('right');
    expect(line?.['notes']).toBe(2);
    expect(JSON.stringify(line)).not.toContain('text');
  });

  it('logs a run drawn on its flow at debug, by its ids and sizes (B-22)', () => {
    const log = new RecordingLogger();
    new LoggingGraphObserver(log.logger).overlaid({
      runId: 'run-1',
      version: 2,
      status: 'running',
      item: 1,
      nodes: 12,
      executions: 30,
    });

    expect(log.withOp('workflow.runGraph')).toEqual([
      expect.objectContaining({ level: 'debug', runId: 'run-1', nodes: 12, executions: 30 }),
    ]);
  });

  it('tells the lines a key takes, and nothing for a path that is not there whole', () => {
    const reading = new YamlWorkflowSourceReader().read(
      'steps:\n  a:\n    action: notify\n    message: m\n  b: x\n  c:\nlist: [1]\n',
    );
    if (reading.kind !== 'read') {
      throw new Error('the text reads');
    }
    expect(reading.span(['steps', 'a'])).toEqual({ start: 2, end: 4 });
    expect(reading.span(['steps', 'b'])).toEqual({ start: 5, end: 5 });
    expect(reading.span(['steps', 'c'])).toEqual({ start: 6, end: 6 });
    expect(reading.span(['steps', 'nope'])).toBeNull();
    expect(reading.span(['list', 'x'])).toBeNull();
    expect(reading.span([])).toBeNull();
  });

  it('places nothing for an empty level', () => {
    expect(new DagreGraphLayout().layout([], [])).toEqual({
      boxes: new Map(),
      links: new Map(),
      width: 0,
      height: 0,
    });
  });

  it('leaves without bends an edge whose end the graph does not have', () => {
    const placement = new GraphPlacement(
      {
        nodes: [
          {
            id: 'a',
            name: 'a',
            kind: 'notify',
            action: 'notify',
            group: null,
            params: {},
            path: ['steps', 'a'],
            unreachable: false,
            description: null,
            engine: null,
          },
        ],
        edges: [
          {
            id: 'a>gone:next',
            from: 'a',
            to: 'gone',
            kind: 'next',
            branch: null,
            condition: null,
            maxVisits: null,
            reason: null,
          },
        ],
        groups: [],
      },
      null,
      new Map(),
      false,
    ).place();
    expect(placement.points.get('a>gone:next')).toEqual([]);
    expect(placement.degraded).toBe(false);
  });
});
