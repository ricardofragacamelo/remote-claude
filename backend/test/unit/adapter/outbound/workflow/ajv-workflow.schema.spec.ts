import { describe, expect, it } from 'vitest';

import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { keysOf, rawOf, workflowText } from '../../../../support/workflow/workflows';

const schema = new AjvWorkflowSchema();

describe('the schema of a workflow, by ajv — plan 32, B-06, D-35', () => {
  it('knows every action and trigger of the proposal, with the plan of the later ones — D-07', () => {
    const { actions, triggers, fields } = schema.catalogue();

    expect(actions.get('session.start')).toBeNull();
    expect(actions.get('foreach')).toBe(34);
    expect(actions.get('question.answer')).toBe(35);
    expect(actions.get('webhook.call')).toBe(37);
    expect(actions.size).toBe(17);
    expect(triggers.get('session.turnCompleted')).toBeNull();
    expect(triggers.get('files.changed')).toBeNull();
    expect(triggers.get('schedule')).toBe(37);
    expect(triggers.size).toBe(11);
    expect(Object.fromEntries(fields)).toEqual({
      responders: 35,
      autonomy: 34,
      git: 34,
      verify: 34,
      'limits.maxIterations': 34,
      'output:handoff': 34,
    });
  });

  it('accepts a valid workflow, and the layout at the end — S-16', () => {
    expect(
      schema.check(
        rawOf(workflowText('steps:\n  a: { action: notify, message: m }\nlayout: { a: { x: 1 } }')),
      ),
    ).toEqual([]);
  });

  it('says each problem as a key of ours, at its place — S-16, S-17', () => {
    const issues = schema.check({
      format: 'remote-claude/workflow@1',
      name: '',
      trigger: { on: 'manual' },
      inputs: { 'Bad Name': { type: 'text', label: 'x' } },
      limits: { maxDepth: 0, timeout: 5 },
      notifyOn: Array.from({ length: 1 }, () => 'never'),
      steps: {
        a: { action: 'notify', message: 'm', loud: true },
        b: { action: 'session.start', workspace: '/w', prompt: 'p', permissions: 'plan' },
        c: { action: 'notify', message: 'm', next: 3 },
        d: { action: 'decision.request', title: 't', questions: [] },
      },
    });

    expect(issues).toEqual(
      expect.arrayContaining([
        { path: ['name'], messageKey: 'workflow.error.invalidText', params: { limit: 1 } },
        {
          path: ['inputs', 'Bad Name'],
          messageKey: 'workflow.error.invalidName',
          params: { name: 'Bad Name' },
        },
        {
          path: ['limits', 'maxDepth'],
          messageKey: 'workflow.error.outOfRange',
          params: { limit: 1 },
        },
        {
          path: ['limits', 'timeout'],
          messageKey: 'workflow.error.invalidType',
          params: { expected: 'string' },
        },
        {
          path: ['notifyOn', 0],
          messageKey: 'workflow.error.invalidValue',
          params: expect.objectContaining({ suggestion: null }),
        },
        {
          path: ['steps', 'a', 'loud'],
          messageKey: 'workflow.error.unknownField',
          params: { field: 'loud' },
        },
        {
          path: ['steps', 'b', 'permissions'],
          messageKey: 'workflow.error.invalidValue',
          params: {
            allowed: 'ask-human, rules-then-human, rules-only, read-only, auto',
            suggestion: 'read-only',
          },
        },
        { path: ['steps', 'c', 'next'], messageKey: 'workflow.error.invalidShape', params: {} },
        {
          path: ['steps', 'd', 'questions'],
          messageKey: 'workflow.error.tooFew',
          params: { limit: 1 },
        },
      ]),
    );
    expect(
      keysOf(
        schema.check({ format: 'remote-claude/workflow@1', name: 'x', trigger: { on: 'manual' } }),
      ),
    ).toEqual(['workflow.error.missingField']);
    expect(
      keysOf(
        schema.check({
          format: 'remote-claude/workflow@1',
          name: 'x',
          trigger: { on: 'manual' },
          steps: {},
        }),
      ),
    ).toEqual(['workflow.error.tooFew']);
    expect(
      keysOf(
        schema.check({
          format: 'remote-claude/workflow@1',
          name: 'x',
          trigger: { on: 'manual' },
          steps: { a: { action: 'notify', message: 'm' } },
          extra: 1,
        }),
      ),
    ).toEqual(['workflow.error.unknownField']);
    expect(
      keysOf(
        schema.check(
          rawOf(
            workflowText(
              `steps:\n  a: { action: decision.request, title: t, questions: [{ prompt: p, options: [a, b, c, d, e] }] }`,
            ),
          ),
        ),
      ),
    ).toEqual(['workflow.error.tooMany']);
  });

  it('says a duration that is not one, a text too long, and a broken branch at the field it broke', () => {
    expect(schema.check(rawOf(workflowText('steps:\n  a: { action: wait, for: 5x }')))).toEqual([
      { path: ['steps', 'a', 'for'], messageKey: 'workflow.error.invalidText', params: {} },
    ]);
    expect(
      keysOf(
        schema.check(
          rawOf(workflowText(`steps:\n  a: { action: notify, message: ${'m'.repeat(501)} }`)),
        ),
      ),
    ).toEqual(['workflow.error.invalidText']);
    expect(
      schema.check(
        rawOf(workflowText('steps:\n  a: { action: notify, message: m, onError: maybe }')),
      ),
    ).toEqual([
      { path: ['steps', 'a', 'onError'], messageKey: 'workflow.error.invalidShape', params: {} },
    ]);
    expect(
      schema.check(
        rawOf(workflowText('steps:\n  a: { action: notify, message: m, next: [{ goto: 1 }] }')),
      ),
    ).toEqual([
      { path: ['steps', 'a', 'next'], messageKey: 'workflow.error.invalidShape', params: {} },
    ]);
  });

  it('refuses a step name outside the pattern, $end included — S-234', () => {
    expect(
      schema.check(rawOf(workflowText('steps:\n  $end: { action: notify, message: m }'))),
    ).toEqual([
      {
        path: ['steps', '$end'],
        messageKey: 'workflow.error.invalidName',
        params: { name: '$end' },
      },
    ]);
  });

  it('refuses a session.prompt with an output schema — S-34', () => {
    expect(
      keysOf(
        schema.check(
          rawOf(
            workflowText(
              'steps:\n  a: { action: session.prompt, session: s, prompt: p, output: { schema: { x: { type: text } } } }',
            ),
          ),
        ),
      ),
    ).toEqual(['workflow.error.unknownField']);
  });
});
