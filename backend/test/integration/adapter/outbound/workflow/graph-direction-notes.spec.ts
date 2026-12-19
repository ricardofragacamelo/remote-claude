import { describe, expect, it } from 'vitest';

import { conditionSummary, dryRun } from '@domain/workflow';
import type { DryRunRequest } from '@domain/workflow';
import type { GraphObserver, WorkflowGraphView } from '@application/workflow';
import { DagreGraphLayout } from '@adapter/outbound/workflow/dagre-graph-layout';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { graphTools } from '../../../../support/workflow/graph-tools';
import { definitionOf, rawOf, workflowText } from '../../../../support/workflow/workflows';

const CHAIN = `steps:
  first: { action: notify, message: one }
  second: { action: notify, message: two }
  third: { action: notify, message: three }`;

function drawn(layout: string, observer?: GraphObserver): WorkflowGraphView {
  const text = workflowText(`${CHAIN}\nlayout: ${layout}`);
  const { graphs } = graphTools({ layout: new DagreGraphLayout(), ...(observer && { observer }) });
  return graphs.of({
    definition: definitionOf(text).definition,
    raw: rawOf(text),
    span: () => null,
    issues: [],
  });
}

function at(view: WorkflowGraphView, id: string): { x: number; y: number } {
  const node = view.nodes.find((each) => each.id === id);
  if (node === undefined) {
    throw new Error(`no node ${id}`);
  }
  return node.position;
}

describe('the direction and the notes of a drawing — plan 40, B-04', () => {
  it('places each next step to the right of the one before, when the text says right — S-11', () => {
    const view = drawn('{ $direction: right }');

    expect(view.direction).toBe('right');
    expect(at(view, 'second').x).toBeGreaterThan(at(view, 'first').x);
    expect(at(view, 'third').x).toBeGreaterThan(at(view, 'second').x);
    expect(at(view, 'second').y).toBe(at(view, 'first').y);
  });

  it('places them down, as before, without the key or with down', () => {
    for (const layout of ['{}', '{ $direction: down }']) {
      const view = drawn(layout);
      expect(view.direction).toBe('down');
      expect(at(view, 'second').y).toBeGreaterThan(at(view, 'first').y);
    }
  });

  it('never reads `$direction` or `$notes` as the place of a step — S-12', () => {
    const view = drawn('{ $direction: right, $notes: [{ id: n1, x: 5, y: 6, text: t }] }');

    expect(view.nodes.every((node) => node.position.source === 'auto')).toBe(true);
    expect(view.nodes.map((node) => node.id)).not.toContain('$notes');
  });

  it('keeps the places the person fixed, in either direction — S-13', () => {
    for (const direction of ['down', 'right']) {
      const view = drawn(`{ $direction: ${direction}, second: { x: 900, y: 40 } }`);
      expect(at(view, 'second')).toMatchObject({ x: 900, y: 40, source: 'layout' });
    }
  });

  it('carries the notes, outside the nodes, each drawn once — S-14, S-22', () => {
    const view = drawn(
      '{ $notes: [{ id: n1, x: 10.4, y: 20.6, text: check }, { id: n1, x: 0, y: 0, text: again }] }',
    );

    expect(view.notes).toEqual([{ id: 'n1', x: 10, y: 21, text: 'check' }]);
    expect(view.nodes.some((node) => node.id === 'n1')).toBe(false);
  });

  it('puts a note whose place is no finite number at the origin — S-23', () => {
    const view = drawn('{ $notes: [{ id: n1, x: .nan, y: .inf, text: t }] }');

    expect(view.notes).toEqual([{ id: 'n1', x: 0, y: 0, text: 't' }]);
  });

  it('draws the sketch of a broken text with its direction and its notes — S-15', async () => {
    const text = workflowText(
      `steps:\n  ask: { action: decision.request }\nlayout: { $direction: right, $notes: [{ id: n1, x: 1, y: 2, text: t }] }`,
    );
    const { validator, graphs } = graphTools({ layout: new DagreGraphLayout() });
    const check = await validator.check(text, 'u1');
    const sketch = check.sketch ?? null;
    expect(sketch).not.toBeNull();

    const view = graphs.of({
      ...(sketch as NonNullable<typeof sketch>),
      span: () => null,
      issues: check.errors,
    });
    expect(view.direction).toBe('right');
    expect(view.notes).toEqual([{ id: 'n1', x: 1, y: 2, text: 't' }]);
  });

  it('leaves the notes out of a dry run — S-16', () => {
    const request: DryRunRequest = {
      inputs: {},
      choices: new Map(),
      values: new Map(),
      from: null,
      failures: new Set(),
      firstBranch: false,
      stepLimit: 200,
      matcher: new Re2PatternMatcher(),
      summary: conditionSummary,
    };
    const plain = dryRun(definitionOf(workflowText(CHAIN)).definition, request);
    const noted = dryRun(
      definitionOf(
        workflowText(`${CHAIN}\nlayout: { $notes: [{ id: n1, x: 1, y: 2, text: first }] }`),
      ).definition,
      request,
    );

    expect(noted).toEqual(plain);
  });

  it('logs the direction and the count of notes', () => {
    const calls: unknown[] = [];
    drawn('{ $direction: right, $notes: [{ id: n1, x: 1, y: 2, text: secret }] }', {
      laidOut: (...args) => {
        calls.push(args[4]);
      },
      degraded: () => undefined,
    });

    expect(calls).toEqual([{ direction: 'right', notes: 1 }]);
  });

  it('carries the notes of each step as its description, and none for the reserved nodes — D-04', () => {
    const text = workflowText(`steps:
  first: { action: notify, message: one, notes: "Tells the team." }
  second: { action: notify, message: two }`);
    const { graphs } = graphTools({ layout: new DagreGraphLayout() });
    const view = graphs.of({
      definition: definitionOf(text).definition,
      raw: rawOf(text),
      span: () => null,
      issues: [],
    });

    expect(view.nodes.find((node) => node.id === 'first')?.description).toBe('Tells the team.');
    expect(view.nodes.find((node) => node.id === 'second')?.description).toBeNull();
    expect(view.nodes.find((node) => node.id === '$trigger')?.description).toBeNull();
  });

  it('draws the same text the same way twice — S-24', () => {
    const layout = '{ $direction: right, $notes: [{ id: n1, x: 1, y: 2, text: t }] }';
    expect(drawn(layout)).toEqual(drawn(layout));
  });
});
