import { describe, expect, it } from 'vitest';

import { dataScope, stepsBefore } from '@domain/workflow';
import type { ScopeItem } from '@domain/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

const INPUTS = `trigger: { on: manual }
inputs:
  repo: { type: text, label: Repository, example: acme }
  count: { type: number, label: '', default: 2 }`;

function scope(body: string, step: string | null, head = INPUTS): readonly ScopeItem[] {
  const found = dataScope(definitionOf(workflowText(body, head)).definition, step);
  if (found === undefined) {
    throw new Error(`no step ${String(step)}`);
  }
  return found;
}

function expressions(items: readonly ScopeItem[], group: ScopeItem['group']): string[] {
  return items.filter((item) => item.group === group).map((item) => item.expression);
}

const SEQUENCE = `steps:
  open:
    action: session.start
    workspace: /w
    permissions: ask-human
    prompt: p
    output:
      schema:
        verdict: { enum: [ok, ko], description: The verdict, example: ok }
        odd: 3
  tell: { action: notify, message: m }
  last: { action: notify, message: l }`;

describe('the data scope of a step — plan 42, B-04', () => {
  it('lists the outputs of every step that runs before, with type, description and example — S-23', () => {
    const items = scope(SEQUENCE, 'last');

    expect(expressions(items, 'steps')).toEqual([
      'steps.open.status',
      'steps.open.output.sessionId',
      'steps.open.output.text',
      'steps.open.output.verdict',
      'steps.tell.status',
    ]);
    expect(items.find((item) => item.expression === 'steps.open.output.verdict')).toEqual({
      expression: 'steps.open.output.verdict',
      group: 'steps',
      type: 'enum',
      description: 'The verdict',
      messageKey: null,
      example: '"ok"',
      step: 'open',
    });
    expect(items.find((item) => item.expression === 'steps.tell.status')).toMatchObject({
      type: 'text',
      messageKey: 'workflow.scope.stepStatus',
      step: 'tell',
    });
    expect(expressions(items, 'maybe')).toEqual([]);
  });

  it('puts the steps of one branch only in "maybe" — S-24', () => {
    const body = `steps:
  decide:
    action: notify
    message: d
    next:
      - when: { inputs.count: { greaterThan: 1 } }
        goto: many
      - goto: one
  many: { action: notify, message: many, next: join }
  one: { action: notify, message: one }
  join: { action: notify, message: j }`;
    const items = scope(body, 'join');

    expect(expressions(items, 'steps')).toEqual(['steps.decide.status']);
    expect(expressions(items, 'maybe')).toEqual(['steps.many.status', 'steps.one.status']);
  });

  it('has the item and the index inside a foreach, and not outside it — S-25', () => {
    const body = `steps:
  each:
    action: foreach
    items: [a, b]
    as: file
    steps:
      read: { action: notify, message: r }
      write: { action: notify, message: w }
  after: { action: notify, message: a }`;
    const inside = scope(body, 'write');

    expect(expressions(inside, 'batch')).toEqual([
      'item.value',
      'item.index',
      'item.number',
      'item.label',
      'file',
    ]);
    expect(expressions(inside, 'steps')).toEqual(['steps.read.status']);
    expect(expressions(scope(body, 'after'), 'batch')).toEqual([]);
    expect(expressions(scope(body, 'after'), 'steps')).toEqual(['steps.each.status']);
  });

  it('has the iteration inside a repeat', () => {
    const body = `steps:
  again:
    action: repeat
    until: { iteration: { greaterThan: 2 } }
    maxIterations: 3
    steps:
      work: { action: notify, message: w }`;

    expect(expressions(scope(body, 'work'), 'batch')).toEqual(['iteration']);
  });

  it('gives the first step only the inputs and what the run brings — S-26', () => {
    const items = scope(SEQUENCE, 'open');

    expect(expressions(items, 'inputs')).toEqual(['inputs.repo', 'inputs.count']);
    expect(expressions(items, 'steps')).toEqual([]);
    expect(expressions(items, 'maybe')).toEqual([]);
    expect(expressions(items, 'run')).toEqual([
      'run.id',
      'run.depth',
      'workflow.name',
      'workflow.version',
      'now',
    ]);
    expect(items[0]).toEqual({
      expression: 'inputs.repo',
      group: 'inputs',
      type: 'text',
      description: 'Repository',
      messageKey: null,
      example: '"acme"',
      step: null,
    });
    expect(items[1]).toMatchObject({ description: null, example: '2' });
  });

  it('gives only the inputs outside every step — S-68', () => {
    expect(scope(SEQUENCE, null).map((item) => item.group)).toEqual(['inputs', 'inputs']);
  });

  it('says nothing of a step the text does not have — S-28', () => {
    expect(dataScope(definitionOf(workflowText(SEQUENCE, INPUTS)).definition, 'ghost')).toBe(
      undefined,
    );
  });

  it('lists what a session trigger brings, and nothing of a session for a schedule — S-142', () => {
    const session = scope(SEQUENCE, 'tell', 'trigger: { on: session.turnCompleted }');
    expect(expressions(session, 'trigger')).toEqual([
      'trigger.on',
      'trigger.session.id',
      'trigger.session.title',
      'trigger.session.workspace',
      'trigger.turn',
      'trigger.lastMessage',
    ]);
    expect(session.find((item) => item.expression === 'trigger.lastMessage')).toMatchObject({
      type: 'text',
      messageKey: 'workflow.scope.triggerLastMessage',
    });

    const scheduled = scope(SEQUENCE, 'tell', "trigger: { on: schedule, cron: '0 9 * * *' }");
    expect(expressions(scheduled, 'trigger')).toEqual(['trigger.on', 'trigger.firedAt']);

    const manual = scope(SEQUENCE, 'tell');
    expect(expressions(manual, 'trigger')).toEqual(['trigger.on']);
  });

  it('gives the answer of a webhook to the steps after it', () => {
    const body = `steps:
  hook: { action: webhook.call, url: 'https://ci.example.com/x' }
  after: { action: notify, message: a }`;

    expect(expressions(scope(body, 'after'), 'steps')).toEqual([
      'steps.hook.status',
      'steps.hook.output.status',
      'steps.hook.output.ok',
      'steps.hook.output.body',
    ]);
  });

  it('counts a step that loops back to itself as read only maybe', () => {
    const body = `steps:
  first: { action: notify, message: f }
  again:
    action: notify
    message: a
    maxVisits: 3
    next:
      - when: { inputs.count: { greaterThan: 1 } }
        goto: again
      - goto: end`;

    expect(expressions(scope(body, 'again'), 'steps')).toEqual(['steps.first.status']);
  });
});

describe('the steps a test from a step presumes ran — plan 42, D-02', () => {
  it('names those before it at its level and around it', () => {
    const body = `steps:
  before: { action: notify, message: b }
  each:
    action: foreach
    items: [a]
    steps:
      read: { action: notify, message: r }
      write: { action: notify, message: w }`;
    const definition = definitionOf(workflowText(body)).definition;

    expect(stepsBefore(definition, 'write').map((step) => step.name)).toEqual(['read', 'before']);
  });
});
