import { describe, expect, it } from 'vitest';

import { conditionSummary, projectWorkflowGraph } from '@domain/workflow';
import type { GraphEdge, GraphNodeKind, ProjectedGraph } from '@domain/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

/** The kinds the catalogue gives — a table of the test's own, the shape the projection is handed. */
const KINDS: Readonly<Record<string, GraphNodeKind>> = {
  'session.start': 'session',
  'decision.request': 'human',
  notify: 'notify',
  wait: 'wait',
};

function graphOf(body: string, head?: string): ProjectedGraph {
  return projectWorkflowGraph(
    definitionOf(workflowText(body, head)).definition,
    (action) => KINDS[action] ?? 'step',
  );
}

function arrows(graph: ProjectedGraph): string[] {
  return graph.edges.map((edge) => `${edge.from} -${edge.kind}-> ${edge.to}`);
}

function edge(graph: ProjectedGraph, from: string, to: string): GraphEdge | undefined {
  return graph.edges.find((each) => each.from === from && each.to === to);
}

const SESSION = 'action: session.start, workspace: /w, prompt: p, permissions: ask-human';

/** The example of §6.1 of the proposal: a review, then one notice or the other. */
const REVIEW = `steps:
  review:
    ${SESSION.replaceAll(', ', '\n    ')}
    output:
      schema:
        verdict: { enum: [approved, changes-requested] }
    next:
      - when: { steps.review.output.verdict: { equals: approved } }
        goto: notify-ok
      - goto: send-back
  notify-ok: { action: notify, message: ok, next: end }
  send-back: { action: notify, message: back }`;

describe('the graph of a workflow — plan 36, B-05', () => {
  it('draws §6.1 as trigger → review → one notice or the other → end — S-08', () => {
    const graph = graphOf(REVIEW);

    expect(graph.nodes.map((node) => `${node.id}:${node.kind}`)).toEqual([
      '$trigger:trigger',
      'review:session',
      'notify-ok:notify',
      'send-back:notify',
      '$end:end',
    ]);
    expect(arrows(graph)).toEqual([
      '$trigger -next-> review',
      'review -branch-> notify-ok',
      'review -else-> send-back',
      'notify-ok -next-> $end',
      'send-back -next-> $end',
    ]);
    expect(edge(graph, 'review', 'notify-ok')?.condition).toBe(
      'steps.review.output.verdict = approved',
    );
    expect(edge(graph, 'review', 'send-back')).toMatchObject({ condition: null, branch: 1 });
    expect(graph.nodes[0]?.params).toEqual({ on: 'manual' });
  });

  it('links an omitted next to the following step, `end` to $end and `fail` to $fail with its reason — S-09', () => {
    const graph = graphOf(`steps:
  a: { action: notify, message: m }
  b: { action: notify, message: m, next: end }
  c: { action: notify, message: m, next: { fail: "no budget" } }`);

    expect(arrows(graph)).toEqual([
      '$trigger -next-> a',
      'a -next-> b',
      'b -next-> $end',
      'c -next-> $fail',
    ]);
    expect(edge(graph, 'c', '$fail')?.reason).toBe('no budget');
    expect(graph.nodes.map((node) => node.id)).toContain('$fail');
  });

  it('draws a goto back as a loop with the maxVisits of its target — S-10', () => {
    const graph = graphOf(`steps:
  review: { ${SESSION}, maxVisits: 3 }
  fix: { action: notify, message: m, next: review }`);

    expect(edge(graph, 'fix', 'review')).toMatchObject({ kind: 'loopBack', maxVisits: 3 });

    const self = graphOf(`steps:
  poll:
    action: wait
    for: 1m
    maxVisits: 5
    next:
      - when: { inputs.done: { equals: true } }
        goto: end
      - goto: poll`);
    expect(edge(self, 'poll', 'poll')).toMatchObject({ kind: 'loopBack', maxVisits: 5, branch: 1 });
  });

  it('draws onError and onExhausted apart from next — S-11', () => {
    const graph = graphOf(`steps:
  a:
    action: notify
    message: m
    onError: { goto: b }
    onExhausted: { goto: c }
  b: { action: notify, message: m, next: end }
  c: { action: notify, message: m }`);

    expect(arrows(graph)).toEqual([
      '$trigger -next-> a',
      'a -next-> b',
      'a -error-> b',
      'a -exhausted-> c',
      'b -next-> $end',
      'c -next-> $end',
    ]);
    expect(new Set(graph.edges.map((each) => each.id)).size).toBe(graph.edges.length);
  });

  it('draws a container as a group with its steps inside, and a group in a group nested — S-12', () => {
    const graph = graphOf(`steps:
  each:
    action: foreach
    items: [a, b]
    steps:
      implement: { ${SESSION} }
      inner:
        action: repeat
        until: { steps.check.output.ok: { equals: true } }
        steps:
          check: { action: notify, message: m }`);

    expect(graph.groups).toEqual([
      { id: 'each', children: ['implement', 'inner'] },
      { id: 'inner', children: ['check'] },
    ]);
    expect(graph.nodes.find((node) => node.id === 'each')).toMatchObject({
      kind: 'group',
      group: null,
      params: { count: 2 },
    });
    expect(graph.nodes.find((node) => node.id === 'check')?.group).toBe('inner');
    // The end of a sub-flow is the end of a batch: the frame says it, no edge does.
    expect(arrows(graph)).toEqual([
      '$trigger -next-> each',
      'implement -next-> inner',
      'each -next-> $end',
    ]);
  });

  it('draws a decision as human and a session by its engine, never naming it — S-13', () => {
    const graph = graphOf(`steps:
  ask: { action: decision.request, title: t, questions: [{ id: q, text: q, kind: confirm }] }
  work: { ${SESSION}, engine: bare }`);

    expect(graph.nodes.find((node) => node.id === 'ask')?.kind).toBe('human');
    expect(graph.nodes.find((node) => node.id === 'work')).toMatchObject({
      kind: 'session',
      engine: 'bare',
      params: {},
    });
  });

  it('draws one step as trigger → step → end — S-14', () => {
    expect(arrows(graphOf('steps:\n  only: { action: notify, message: m }'))).toEqual([
      '$trigger -next-> only',
      'only -next-> $end',
    ]);
  });

  it('marks a goto to no step with a ghost, and a step no run reaches — S-16', () => {
    const graph = graphOf(`steps:
  a: { action: notify, message: m, next: nope }
  b: { action: notify, message: m }`);

    expect(edge(graph, 'a', '$missing:nope')).toBeDefined();
    expect(graph.nodes.find((node) => node.id === '$missing:nope')).toMatchObject({
      kind: 'missing',
      name: 'nope',
      params: { step: 'nope' },
    });
    expect(graph.nodes.find((node) => node.id === 'b')?.unreachable).toBe(true);
    expect(graph.nodes.find((node) => node.id === 'a')?.unreachable).toBe(false);
  });

  it('projects a text the semantic validation refuses, as it reads — S-17', () => {
    const graph = graphOf(`steps:
  loop: { action: notify, message: m, next: loop }`);

    expect(edge(graph, 'loop', 'loop')).toMatchObject({ kind: 'loopBack', maxVisits: 1 });
  });

  it('is pure: the same workflow gives the same graph twice — S-18', () => {
    expect(graphOf(REVIEW)).toEqual(graphOf(REVIEW));
  });

  it('keeps the place of each step in the text, for the editor to reveal', () => {
    const graph = graphOf(REVIEW);

    expect(graph.nodes.find((node) => node.id === 'send-back')?.path).toEqual([
      'steps',
      'send-back',
    ]);
    expect(graph.nodes.find((node) => node.id === '$end')?.path).toBeNull();
  });
});

describe('the summary of a condition — plan 36, D-19', () => {
  it('writes each operator as a symbol, the same in every language', () => {
    expect(
      conditionSummary({
        all: [{ 'steps.a.output.n': { greaterThan: 2 } }, { 'steps.a.output.n': { lessThan: 9 } }],
        any: [{ 'inputs.kind': { in: ['a', 'b'] } }, { 'inputs.tags': { contains: 'x' } }],
        not: { 'inputs.name': { startsWith: 'tmp' } },
        'inputs.title': { matches: '^v[0-9]' },
        'inputs.mode': { notEquals: 'off' },
        'steps.b.output': { exists: true },
        'steps.c.output': { exists: false },
        'inputs.list': { isEmpty: true },
        'inputs.other': { isEmpty: false },
        'inputs.weird': { unheard: 1 },
        'inputs.bare': 'value',
      }),
    ).toBe(
      '(steps.a.output.n > 2 ∧ steps.a.output.n < 9) ∧ (inputs.kind ∈ ["a","b"] ∨ inputs.tags ∋ x)' +
        ' ∧ ¬(inputs.name ^= tmp) ∧ inputs.title ~ ^v[0-9] ∧ inputs.mode ≠ off ∧ ∃ steps.b.output' +
        ' ∧ ∄ steps.c.output ∧ inputs.list = ∅ ∧ inputs.other ≠ ∅ ∧ inputs.weird unheard 1' +
        ' ∧ inputs.bare = null',
    );
  });

  it('cuts a condition past the bound of the contract', () => {
    const summary = conditionSummary({ [`inputs.${'x'.repeat(600)}`]: { equals: 1 } });

    expect(summary).toHaveLength(500);
    expect(summary.endsWith('…')).toBe(true);
  });
});
