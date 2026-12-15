import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

import { WorkflowActionCatalogue, actionKey } from '@application/workflow';
import type { WorkflowInstallation } from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { actionShapesOf } from '@adapter/outbound/workflow/workflow-action-shapes';
import { snapshot } from '../../../../support/workflow/workflows';

type Node = Record<string, unknown>;

/** The format as the contract publishes it — copied before a test bends it. */
function formatSchema(): Node {
  return structuredClone(
    createRequire(import.meta.url)('@remote-claude/contracts/formats/workflow.schema.json') as Node,
  );
}

function installation(actions: readonly string[]): WorkflowInstallation {
  const shot = snapshot();
  return {
    engines: () => shot.engines,
    defaultEngine: () => shot.defaultEngine,
    ceilings: shot.ceilings,
    home: '/home/someone',
    availability: () => ({ actions: new Set(actions), triggers: new Set(), plans: new Set() }),
    matcher: shot.matcher,
  };
}

describe('the catalogue of actions — plan 36, B-07', () => {
  const catalogue = new WorkflowActionCatalogue(
    new AjvWorkflowSchema(),
    installation(['session.start', 'notify', 'foreach']),
  );

  it('lists each action of workflow@1 with its fields, types, required ones, enums and keys — S-27', () => {
    const actions = catalogue.list();
    const start = actions.find((entry) => entry.action === 'session.start');

    expect(actions.map((entry) => entry.action)).toContain('webhook.call');
    expect(start).toMatchObject({
      node: 'session',
      container: false,
      available: true,
      plan: null,
      capability: null,
      labelKey: 'workflowAction.sessionStart.label',
      helpKey: 'workflowAction.sessionStart.help',
    });
    const fields = new Map(start?.fields.map((field) => [field.name, field]));
    expect(fields.get('workspace')).toMatchObject({ type: 'path', required: true });
    expect(fields.get('prompt')).toMatchObject({ type: 'template', required: true });
    expect(fields.get('permissions')).toMatchObject({ type: 'permissions', required: true });
    expect(fields.get('waitFor')).toMatchObject({
      type: 'enum',
      options: ['turn', 'close', 'none'],
      required: false,
    });
    expect(fields.get('holdFor')?.type).toBe('duration');
    expect(fields.get('allow')).toMatchObject({ type: 'list', max: 50 });
    expect(fields.get('output')).toMatchObject({
      type: 'output',
      capability: 'structuredOutput',
      labelKey: 'workflowField.output.label',
      helpKey: 'workflowField.output.help',
    });
    expect(fields.get('closeAfter')?.type).toBe('boolean');
    expect(fields.get('engine')?.type).toBe('engine');
    expect(fields.get('next')?.type).toBe('next');
    expect(fields.get('onError')?.type).toBe('fallback');
    expect(fields.get('maxVisits')?.type).toBe('number');
    expect(fields.has('action')).toBe(false);
  });

  it('marks a container as a group, an action this installation does not run with its plan', () => {
    const each = catalogue.list().find((entry) => entry.action === 'foreach');
    const answer = catalogue.list().find((entry) => entry.action === 'question.answer');
    const mail = catalogue.list().find((entry) => entry.action === 'email.send');

    expect(each).toMatchObject({ node: 'group', container: true, available: true, plan: null });
    expect(each?.fields.find((field) => field.name === 'items')?.type).toBe('items');
    expect(each?.fields.find((field) => field.name === 'steps')?.type).toBe('steps');
    expect(answer).toMatchObject({
      node: 'answer',
      capability: 'questions',
      available: false,
      plan: 35,
    });
    expect(mail).toMatchObject({ node: 'notify', available: false, plan: 37 });
    expect(catalogue.kindOf('foreach')).toBe('group');
    expect(catalogue.kindOf('decision.request')).toBe('human');
    expect(catalogue.kindOf('nothing.known')).toBe('step');
    expect(catalogue.list()).toBe(catalogue.list());
  });

  it('shows an action added to the schema with no change anywhere else — S-28', () => {
    const schema = formatSchema();
    const defs = schema['$defs'] as Record<string, Node>;
    defs['probe'] = {
      type: 'object',
      required: ['action', 'target'],
      'x-plan': 99,
      properties: {
        action: { const: 'probe.ping' },
        target: { type: 'string' },
        tries: { type: 'integer', maximum: 7 },
        mode: { oneOf: [{ const: 'a' }, { type: 'object' }] },
      },
    };
    defs['bare'] = {
      type: 'object',
      properties: { action: { const: 'probe.bare' }, odd: { $ref: '#/$defs/nothingKnown' } },
    };
    (defs['step'] as { oneOf: Node[] }).oneOf.push(
      { $ref: '#/$defs/probe' },
      { $ref: '#/$defs/bare' },
    );

    const probe = actionShapesOf(schema).find((shape) => shape.action === 'probe.ping');

    expect(probe).toMatchObject({ plan: 99, container: false });
    expect(probe?.fields.slice(0, 3)).toEqual([
      { name: 'target', type: 'text', required: true, options: [], max: null },
      { name: 'tries', type: 'number', required: false, options: [], max: 7 },
      { name: 'mode', type: 'text', required: false, options: [], max: null },
    ]);
    expect(probe?.fields.map((field) => field.name)).toContain('next');
    const bare = actionShapesOf(schema).find((shape) => shape.action === 'probe.bare');
    expect(bare).toMatchObject({ plan: null, container: false });
    expect(bare?.fields[0]).toEqual({
      name: 'odd',
      type: 'text',
      required: false,
      options: [],
      max: null,
    });
  });

  it('names an action as one segment of a key', () => {
    expect(actionKey('session.start')).toBe('sessionStart');
    expect(actionKey('notify')).toBe('notify');
    expect(actionKey('email.send')).toBe('emailSend');
  });
});

describe('the fields of the top of a text — plan 40, B-14, D-11', () => {
  it('lists the top of the format with its controls, never the format, the steps nor the drawing — S-67', () => {
    const top = new AjvWorkflowSchema().topFields();
    const names = top.map((field) => field.name);

    expect(names).toEqual(expect.arrayContaining(['name', 'description', 'trigger', 'inputs']));
    expect(names).not.toContain('format');
    expect(names).not.toContain('steps');
    expect(names).not.toContain('layout');
    expect(top.find((field) => field.name === 'name')).toMatchObject({
      type: 'text',
      required: true,
    });
  });

  it('gives each the keys of its words, as a step field has', () => {
    const catalogue = new WorkflowActionCatalogue(
      new AjvWorkflowSchema(),
      installation(['notify']),
    );
    const name = catalogue.top().find((field) => field.name === 'name');

    expect(name).toMatchObject({
      labelKey: 'workflowField.name.label',
      helpKey: 'workflowField.name.help',
      capability: null,
    });
    expect(catalogue.top()).toBe(catalogue.top());
  });
});
