import { describe, expect, it } from 'vitest';

import {
  WorkflowActionCatalogue,
  WorkflowDrawings,
  WorkflowGraphs,
  WorkflowValidator,
  gridLevel,
} from '@application/workflow';
import type { GraphLayout, WorkflowInstallation } from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { snapshot, workflowText } from '../../../support/workflow/workflows';

function installation(): WorkflowInstallation {
  const shot = snapshot();
  return {
    engines: () => shot.engines,
    defaultEngine: () => shot.defaultEngine,
    ceilings: shot.ceilings,
    home: '/home/someone',
    availability: () => ({
      actions: new Set(['session.start', 'notify', 'wait']),
      triggers: new Set(['manual']),
      plans: new Set(),
    }),
    matcher: shot.matcher,
  };
}

/** A layout that puts every box in the grid — the shape of the answer, without a library. */
const GRID: GraphLayout = { layout: (boxes) => gridLevel(boxes) };

function drawings(): { drawings: WorkflowDrawings; validator: WorkflowValidator } {
  const shapes = installation();
  const schema = new AjvWorkflowSchema();
  const validator = new WorkflowValidator(new YamlWorkflowSourceReader(), schema, shapes, {
    allowed: () => Promise.resolve(true),
  });
  const graphs = new WorkflowGraphs(
    new WorkflowActionCatalogue(schema, shapes),
    shapes,
    GRID,
    { maxOpenSteps: 200, deadlineMs: 2_000 },
    { laidOut: () => undefined, degraded: () => undefined },
    () => 0,
  );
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

  it('draws nothing for a text that does not parse, or does not pass the schema — D-20, S-17', async () => {
    const { drawings: drawn, validator } = drawings();

    expect(drawn.ofCheck(await validator.check('format: [', 'u'))).toBeNull();
    expect(
      drawn.ofCheck(await validator.check(workflowText('steps:\n  a: { action: notify }'), 'u')),
    ).toBeNull();
    expect(drawn.ofVersion({ source: 'not: [a', errors: [] })).toBeNull();
    expect(drawn.ofVersion({ source: 'format: other\nname: x', errors: [] })).toBeNull();
    expect(
      drawn.ofVersion({ source: workflowText('steps:\n  a: { action: notify }'), errors: [] }),
    ).toBeNull();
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
});
