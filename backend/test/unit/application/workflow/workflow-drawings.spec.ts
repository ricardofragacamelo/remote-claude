import { describe, expect, it } from 'vitest';

import { WorkflowDrawings } from '@application/workflow';
import type { WorkflowValidator } from '@application/workflow';
import { graphInstallation, graphTools } from '../../../support/workflow/graph-tools';
import { workflowText } from '../../../support/workflow/workflows';

function drawings(actions: readonly string[] = ['session.start', 'notify', 'wait']): {
  drawings: WorkflowDrawings;
  validator: WorkflowValidator;
} {
  const { validator, graphs } = graphTools({ shapes: graphInstallation(actions) });
  return { drawings: new WorkflowDrawings(validator, graphs), validator };
}

const TEXT = workflowText(`steps:
  first:
    action: notify
    message: m
  second:
    action: session.start
    workspace: /w
    prompt: p
    permissions: ask-human
    engine: bare`);

describe('the drawing of a text and of a version — plan 36, B-06', () => {
  it('draws a text that passed the schema, with the lines of each step and its errors on it', async () => {
    const { drawings: drawn, validator } = drawings();
    const check = await validator.check(
      `${TEXT}\n    next: end\n  orphan: { action: notify, message: m }`,
      'u',
    );
    const graph = drawn.ofCheck(check);

    expect(graph?.nodes.find((node) => node.id === 'first')?.lines).toEqual({ start: 5, end: 7 });
    expect(graph?.nodes.find((node) => node.id === 'second')).toMatchObject({
      lines: { start: 8, end: 14 },
      capabilities: [],
    });
    expect(graph?.nodes.find((node) => node.id === 'orphan')?.errors).toEqual([
      expect.objectContaining({ path: 'steps.orphan', messageKey: 'workflow.error.unreachable' }),
    ]);
    expect(graph?.nodes.find((node) => node.id === '$trigger')?.lines).toBeNull();
  });

  it('draws nothing for a text that does not parse, or is not ours — D-20, S-17', async () => {
    const { drawings: drawn, validator } = drawings();

    expect(drawn.ofCheck(await validator.check('format: [', 'u'))).toBeNull();
    expect(drawn.ofCheck(await validator.check('format: other\nname: x', 'u'))).toBeNull();
    expect(drawn.ofVersion({ source: 'not: [a', errors: [] })).toBeNull();
    expect(drawn.ofVersion({ source: 'format: other\nname: x', errors: [] })).toBeNull();
    // A version kept with an error of the schema is drawn by its sketch (plan 39, D-08).
    expect(
      drawn.ofVersion({ source: workflowText('steps:\n  a: { action: notify }'), errors: [] })
        ?.sketch,
    ).toBe(true);
    expect(drawn.ofVersion({ source: workflowText('steps:\n  a: 3'), errors: [] })).toBeNull();
  });

  it('draws a version kept with the errors found when it was saved', () => {
    const { drawings: drawn } = drawings();
    const graph = drawn.ofVersion({
      source: TEXT,
      errors: [
        { path: 'steps.first.message', line: 7, column: 5, messageKey: 'k', params: {} },
        { path: 'limits', line: 2, column: 1, messageKey: 'top', params: {} },
      ],
    });

    expect(graph?.nodes.find((node) => node.id === 'first')?.errors).toHaveLength(1);
    expect(graph?.nodes.flatMap((node) => node.errors).map((error) => error.messageKey)).toEqual([
      'k',
    ]);
  });

  it('refuses the names a node of the drawing takes — S-19', async () => {
    const { validator } = drawings();
    for (const name of ['$trigger', '$end', '$fail']) {
      const check = await validator.check(
        workflowText(`steps:\n  "${name}": { action: notify, message: m }`),
        'u',
      );
      expect(check.valid).toBe(false);
      expect(check.errors.map((error) => error.messageKey)).toContain('workflow.error.invalidName');
    }
  });

  it('draws a text that does not pass the schema by its sketch, the broken step marked — plan 39, S-13', async () => {
    const { drawings: drawn, validator } = drawings(['notify', 'decision.request']);
    const check = await validator.check(
      workflowText(`steps:
  first:
    action: notify
    message: m
    next: ask
  ask:
    action: decision.request
    next: last
  last:
    action: notify
    message: done`),
      'u',
    );
    const graph = drawn.ofCheck(check);

    expect(check.valid).toBe(false);
    expect(graph?.sketch).toBe(true);
    const ask = graph?.nodes.find((node) => node.id === 'ask');
    expect(ask).toMatchObject({ kind: 'human', action: 'decision.request' });
    expect(ask?.errors.map((error) => error.params['field']).sort()).toEqual([
      'questions',
      'title',
    ]);
    // Its place in the flow is the text's: the links to its neighbours are there (S-14).
    expect(graph?.edges.some((edge) => edge.from === 'first' && edge.to === 'ask')).toBe(true);
    expect(graph?.edges.some((edge) => edge.from === 'ask' && edge.to === 'last')).toBe(true);
    // Only the broken one is marked (S-15).
    expect(graph?.nodes.find((node) => node.id === 'last')?.errors).toEqual([]);
  });

  it('draws a valid text as before, no sketch — plan 39, S-19', async () => {
    const { drawings: drawn, validator } = drawings();
    const graph = drawn.ofCheck(await validator.check(TEXT, 'u'));

    expect(graph?.sketch).toBeUndefined();
  });
});
