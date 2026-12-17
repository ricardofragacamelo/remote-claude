import { describe, expect, it } from 'vitest';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { fixable, helpOf, placeOf, problemsRequest } from '@/features/workflow-editor/lib/problems';
import { STARTER_SESSION, starterFields } from '@/features/workflow-editor/lib/starter';
import { anAction } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';

const issue = (
  path: string,
  params: Record<string, unknown> = {},
  more: Partial<WorkflowIssue> = {},
): WorkflowIssue => ({
  path,
  line: 3,
  column: 1,
  messageKey: 'workflow.error.missingField',
  params,
  ...more,
});

describe('where a problem is — plan 39, B-15', () => {
  it('reads the step, the deepest one in a group, and the field — S-71', () => {
    expect(placeOf(issue('steps.ask', { field: 'title' }))).toEqual({
      step: 'ask',
      field: 'title',
    });
    expect(placeOf(issue('steps.g.steps.b.message'))).toEqual({ step: 'b', field: 'message' });
    expect(placeOf(issue('limits.maxCost'))).toEqual({ step: null, field: 'limits' });
    expect(placeOf(issue(''))).toEqual({ step: null, field: null });
  });

  it('gives the help of a field of the step’s action, with its starter’s example — S-71', () => {
    const title = {
      ...anAction('x').fields[0]!,
      name: 'title',
      helpKey: 'workflowField.title.help',
      children: [],
      item: null,
      entry: null,
      discriminator: null,
    };
    const actions = [
      anAction('decision.request', {
        fields: [title],
        starter: 'title: Decide\nquestions: [a]',
      }),
      anAction('notify', { fields: [title], starter: 'not: [yaml' }),
    ];
    const graph = aGraph(
      [
        aNode('ask', 'human', { x: 0, y: 0 }, { action: 'decision.request' }),
        aNode('tell', 'notify', { x: 0, y: 0 }, { action: 'notify' }),
      ],
      [],
    );

    expect(helpOf({ step: 'ask', field: 'title' }, graph, actions)).toEqual({
      helpKey: 'workflowField.title.help',
      example: 'Decide',
    });
    expect(helpOf({ step: 'tell', field: 'title' }, graph, actions)?.example).toBeNull();
    expect(helpOf({ step: 'ask', field: 'other' }, graph, actions)).toBeNull();
    expect(helpOf({ step: 'gone', field: 'title' }, graph, actions)).toBeNull();
    expect(helpOf({ step: null, field: 'title' }, graph, actions)).toBeNull();
  });

  it('says which corrections this build applies — S-76, S-08', () => {
    const fix = { kind: 'addField', path: 'steps.a', field: 'x', value: '1' } as const;
    expect(fixable(issue('steps.a', {}, { fix }))).toBe(true);
    expect(fixable(issue('steps.a'))).toBe(false);
    expect(fixable(issue('steps.a', {}, { fix: { ...fix, kind: 'guess' } as never }))).toBe(false);
  });

  it('writes the request for the assistant, each problem on its line — S-78', () => {
    expect(
      problemsRequest(
        [issue('steps.a'), issue('limits', {}, { line: null })],
        (each) => `said ${each.path}`,
        'Fix these:',
      ),
    ).toBe('Fix these:\n- 3: said steps.a\n- said limits');
  });
});

describe('the fields a new step is born with — plan 39, B-12', () => {
  const TEXT = 'steps:\n  open:\n    action: session.start\n  later:\n    action: session.start\n';

  it('reads the starter, naming the last session of the text — S-57', () => {
    expect(starterFields(TEXT, `session: ${STARTER_SESSION}\nprompt: Go`)).toEqual({
      session: 'later',
      prompt: 'Go',
    });
    expect(starterFields('steps: {}', `session: ${STARTER_SESSION}`)).toEqual({
      session: STARTER_SESSION,
    });
    expect(starterFields(TEXT, 'message: Hi')).toEqual({ message: 'Hi' });
  });

  it('gives nothing for an empty, broken or odd starter, and reads a broken text as no session', () => {
    expect(starterFields(TEXT, '')).toEqual({});
    expect(starterFields(TEXT, 'a: [')).toEqual({});
    expect(starterFields(TEXT, '- a')).toEqual({});
    expect(starterFields(TEXT, '3')).toEqual({});
    expect(starterFields('steps: [', `session: ${STARTER_SESSION}`)).toEqual({
      session: STARTER_SESSION,
    });
    expect(starterFields('just text', `session: ${STARTER_SESSION}`)).toEqual({
      session: STARTER_SESSION,
    });
  });
});
