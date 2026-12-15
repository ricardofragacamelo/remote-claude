import { describe, expect, it } from 'vitest';

import {
  CURRENT_FORMAT,
  fixOf,
  sketchOf,
  starterField,
  stepPathOf,
  WorkflowDrawings,
} from '@application/workflow';
import type { WorkflowIssue } from '@domain/workflow';
import { graphInstallation, graphTools } from '../../../support/workflow/graph-tools';
import { workflowText } from '../../../support/workflow/workflows';

const issue = (
  path: WorkflowIssue['path'],
  messageKey: string,
  params: Record<string, unknown> = {},
): WorkflowIssue => ({ path, messageKey, params });

/** A starter read the way the validator reads it — a map per action, `null` for an unknown one. */
const STARTERS: Record<string, Record<string, unknown>> = {
  notify: { message: 'Something to tell.' },
  'decision.request': { title: 'Decide', questions: [{ id: 'choice', kind: 'confirm' }] },
  foreach: { items: ['a'], steps: { each: { action: 'notify', message: 'x' } } },
};
const readStarter = (action: string) => STARTERS[action] ?? null;

describe('the path of the step an issue is in — plan 39, B-05', () => {
  it('is the step, the deepest one inside a group, or none at the top', () => {
    expect(stepPathOf(['steps', 'a', 'title'])).toEqual(['steps', 'a']);
    expect(stepPathOf(['steps', 'g', 'steps', 'b', 'message'])).toEqual([
      'steps',
      'g',
      'steps',
      'b',
    ]);
    expect(stepPathOf(['steps', 'a'])).toEqual(['steps', 'a']);
    expect(stepPathOf(['trigger', 'on'])).toBeNull();
    expect(stepPathOf([])).toBeNull();
    // `steps` as a value of a field, not a step's place, is not a step.
    expect(stepPathOf(['inputs', 'steps', 'x'])).toBeNull();
    expect(stepPathOf(['steps', 0, 'x'])).toBeNull();
  });
});

describe('the field of a starter — plan 39, B-05', () => {
  it('reads a scalar, a block, and nothing for what the starter lacks', () => {
    expect(starterField('decision.request', 'title')).toBe('"Decide how to go on"');
    expect(starterField('decision.request', 'questions')).toBe(
      '- id: choice\n  kind: confirm\n  prompt: "Go on?"',
    );
    expect(starterField('decision.request', 'context')).toBeNull();
    expect(starterField('nothing.here', 'title')).toBeNull();
    expect(starterField(undefined, 'title')).toBeNull();
  });
});

describe('the certain correction of a problem — plan 39, B-05', () => {
  const raw = {
    steps: { ask: { action: 'decision.request' }, odd: { action: 'nothing.here' } },
  };

  it('adds a field a step lacks with its starter’s value — S-21', () => {
    expect(
      fixOf(issue(['steps', 'ask'], 'workflow.error.missingField', { field: 'title' }), raw),
    ).toEqual({
      kind: 'addField',
      path: 'steps.ask',
      field: 'title',
      value: '"Decide how to go on"',
    });
  });

  it('gives none for a field the starter lacks, or an action it does not know — S-22', () => {
    expect(
      fixOf(issue(['steps', 'ask'], 'workflow.error.missingField', { field: 'context' }), raw),
    ).toBeNull();
    expect(
      fixOf(issue(['steps', 'odd'], 'workflow.error.missingField', { field: 'title' }), raw),
    ).toBeNull();
    expect(
      fixOf(issue(['steps', 'gone'], 'workflow.error.missingField', { field: 'title' }), raw),
    ).toBeNull();
    expect(fixOf(issue(['steps', 'ask'], 'workflow.error.missingField', {}), raw)).toBeNull();
  });

  it('adds what the top lacks when its value is certain — S-23', () => {
    expect(fixOf(issue([], 'workflow.error.missingField', { field: 'trigger' }), raw)).toEqual({
      kind: 'addField',
      path: '',
      field: 'trigger',
      value: '{ on: manual }',
    });
    expect(fixOf(issue([], 'workflow.error.missingField', { field: 'name' }), raw)?.value).toBe(
      '"New workflow"',
    );
    expect(fixOf(issue([], 'workflow.error.missingField', { field: 'steps' }), raw)).toBeNull();
  });

  it('removes a field the format does not know — S-24', () => {
    expect(
      fixOf(
        issue(['steps', 'ask', 'colour'], 'workflow.error.unknownField', { field: 'colour' }),
        raw,
      ),
    ).toEqual({ kind: 'removeField', path: 'steps.ask', field: 'colour', value: null });
  });

  it('sets a format that is not ours, and guesses nothing else — S-25', () => {
    expect(fixOf(issue(['format'], 'workflow.error.unknownFormat'), raw)).toEqual({
      kind: 'setFormat',
      path: '',
      field: 'format',
      value: CURRENT_FORMAT,
    });
    expect(fixOf(issue(['steps', 'ask'], 'workflow.error.unreachable'), raw)).toBeNull();
    expect(fixOf(issue(['steps', 'ask'], 'workflow.error.unknownField', {}), null)).toBeNull();
  });
});

describe('the sketch of a broken text — plan 39, B-05', () => {
  it('gives a broken step its starter, keeping its action and its place — S-13, S-14', () => {
    const raw = {
      steps: { ask: { action: 'decision.request', next: 'last', colour: 'red' } },
    };
    const sketch = sketchOf(
      raw,
      [issue(['steps', 'ask'], 'workflow.error.missingField', { field: 'title' })],
      readStarter,
    );

    expect(sketch).toEqual({
      steps: {
        ask: {
          title: 'Decide',
          questions: [{ id: 'choice', kind: 'confirm' }],
          action: 'decision.request',
          next: 'last',
        },
      },
    });
    // The text's own structure is never touched.
    expect(raw.steps.ask).toHaveProperty('colour', 'red');
  });

  it('sketches a child inside a group and keeps the group’s children — S-15', () => {
    const raw = {
      steps: {
        loop: {
          action: 'foreach',
          steps: { inner: { action: 'notify' }, fine: { action: 'notify', message: 'm' } },
        },
      },
    };
    const sketch = sketchOf(
      raw,
      [
        issue(['steps', 'loop', 'steps', 'inner'], 'workflow.error.missingField', {
          field: 'message',
        }),
        issue(['steps', 'loop'], 'workflow.error.missingField', { field: 'items' }),
      ],
      readStarter,
    );

    expect(sketch?.['steps']).toEqual({
      loop: {
        items: ['a'],
        action: 'foreach',
        steps: {
          inner: { message: 'Something to tell.', action: 'notify' },
          fine: { action: 'notify', message: 'm' },
        },
      },
    });
  });

  it('gives the top its defaults and drops what it does not know — S-16', () => {
    const sketch = sketchOf(
      { name: 'x', colour: 'red', layout: 3, steps: {} },
      [
        issue([], 'workflow.error.missingField', { field: 'trigger' }),
        issue([], 'workflow.error.missingField', { field: 'name' }),
        issue(['colour'], 'workflow.error.unknownField', { field: 'colour' }),
        issue(['layout'], 'workflow.error.invalidType', { expected: 'object' }),
      ],
      readStarter,
    );

    expect(sketch).toEqual({ name: 'Sketch', trigger: { on: 'manual' }, steps: {} });
    expect(
      sketchOf(
        { trigger: { on: 3 } },
        [issue(['trigger', 'on'], 'workflow.error.invalidType')],
        readStarter,
      ),
    ).toEqual({ trigger: { on: 'manual' } });
  });

  it('gives up on a step with no action to be born from — S-18', () => {
    expect(
      sketchOf(
        { steps: { odd: { action: 'nothing.here' } } },
        [issue(['steps', 'odd'], 'workflow.error.missingField', { field: 'x' })],
        readStarter,
      ),
    ).toBeNull();
    expect(
      sketchOf(
        { steps: 'not a map' },
        [issue(['steps', 'a'], 'workflow.error.missingField', { field: 'x' })],
        readStarter,
      ),
    ).toBeNull();
  });
});

describe('the sketch in the validation — plan 39, B-05', () => {
  const tools = () => graphTools({ shapes: graphInstallation(['notify', 'decision.request']) });

  it('never changes the verdict, the errors or the warnings — S-20', async () => {
    const { validator } = tools();
    const check = await validator.check(
      workflowText('steps:\n  ask:\n    action: decision.request'),
      'u',
    );

    expect(check.valid).toBe(false);
    expect(check.definition).toBeNull();
    expect(check.sketch?.definition.steps.has('ask')).toBe(true);
    expect(check.errors.map((error) => error.fix?.field).sort()).toEqual(['questions', 'title']);
  });

  it('draws nothing when the sketch does not pass either — S-18', async () => {
    const { validator, graphs } = tools();
    const check = await validator.check(workflowText('steps:\n  odd: 3'), 'u');

    expect(check.sketch ?? null).toBeNull();
    expect(new WorkflowDrawings(validator, graphs).ofCheck(check)).toBeNull();
  });
});
