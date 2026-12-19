import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

import { WorkflowActionCatalogue, actionKey, textKeyOf } from '@application/workflow';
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

/** The type of each of [names] among [fields]. */
function typesOf(
  fields: readonly { name: string; type: string }[] | undefined,
  names: readonly string[],
): Record<string, string | undefined> {
  return Object.fromEntries(
    names.map((name) => [name, fields?.find((field) => field.name === name)?.type]),
  );
}

/** The field [name] among the children of [field]. */
function childOf<T extends { name: string; children: readonly T[] }>(
  field: T | undefined,
  name: string,
): T | undefined {
  return field?.children.find((child) => child.name === name);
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
    expect(fields.get('prompt')).toMatchObject({ type: 'longTemplate', required: true });
    expect(typesOf(start?.fields, ['title', 'model', 'effort', 'notes', 'onExhausted'])).toEqual({
      title: 'template',
      model: 'model',
      effort: 'effort',
      notes: 'longText',
      onExhausted: 'fallback',
    });
    expect(fields.get('permissions')).toMatchObject({ type: 'permissions', required: true });
    expect(fields.get('waitFor')).toMatchObject({
      type: 'enum',
      options: ['turn', 'close', 'none'],
      required: false,
    });
    expect(fields.get('allow')).toMatchObject({ type: 'list', max: 50 });
    expect(fields.get('output')).toMatchObject({
      type: 'output',
      capability: 'structuredOutput',
      labelKey: 'workflowField.output.label',
      helpKey: 'workflowField.output.help',
    });
    expect(
      typesOf(start?.fields, ['holdFor', 'closeAfter', 'engine', 'next', 'onError', 'maxVisits']),
    ).toEqual({
      holdFor: 'duration',
      closeAfter: 'boolean',
      engine: 'engine',
      next: 'next',
      onError: 'fallback',
      maxVisits: 'number',
    });
    expect(fields.has('action')).toBe(false);
  });

  it('draws the recipient and the webhook address with controls of their own, and the mail texts long — plan 37, D-26, S-116', () => {
    const typesOf = (action: string): Record<string, string> =>
      Object.fromEntries(
        (catalogue.list().find((entry) => entry.action === action)?.fields ?? []).map((field) => [
          field.name,
          field.type,
        ]),
      );

    expect(typesOf('email.send')).toMatchObject({
      to: 'recipient',
      subject: 'longTemplate',
      body: 'longTemplate',
      includeContent: 'boolean',
    });
    expect(typesOf('webhook.call')).toMatchObject({
      url: 'webhook',
      method: 'enum',
      body: 'longTemplate',
    });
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
      {
        name: 'target',
        type: 'text',
        required: true,
        options: [],
        max: null,
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'tries',
        type: 'number',
        required: false,
        options: [],
        max: 7,
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'mode',
        type: 'text',
        required: false,
        options: [],
        max: null,
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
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
      children: [],
      item: null,
      entry: null,
      discriminator: null,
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

describe('the fields inside a field — what the editor draws a control of (B-07, D-11)', () => {
  const catalogue = new WorkflowActionCatalogue(new AjvWorkflowSchema(), installation(['notify']));
  const top = new Map(catalogue.top().map((field) => [field.name, field]));
  const start = catalogue.list().find((entry) => entry.action === 'session.start');
  const startField = (name: string) => start?.fields.find((field) => field.name === name);

  it('draws the trigger as a union told apart by `on`, each kind with its own fields', () => {
    const trigger = top.get('trigger');
    const schedule = trigger?.children.find((variant) => variant.options.includes('schedule'));

    expect(trigger).toMatchObject({ type: 'union', discriminator: 'on' });
    expect(schedule?.children.map((field) => [field.name, field.type])).toEqual(
      expect.arrayContaining([
        ['cron', 'cron'],
        ['timezone', 'timezone'],
      ]),
    );
  });

  it('draws the inputs as a map of objects, and the responders as objects with an agent of their own', () => {
    const inputs = top.get('inputs');
    const architect = top.get('responders')?.children.find((field) => field.name === 'architect');

    expect(inputs).toMatchObject({ type: 'map', entry: { type: 'object' } });
    expect(inputs?.entry?.children.length).toBeGreaterThan(0);
    expect(architect?.children.map((field) => [field.name, field.type])).toEqual(
      expect.arrayContaining([
        ['prompt', 'longText'],
        ['model', 'model'],
        ['effort', 'effort'],
      ]),
    );
  });

  it('offers the kinds a step may allow, and the remediations a step may narrow to — never a text typed by hand', () => {
    const kind = childOf(startField('allow')?.item ?? undefined, 'kind');
    const offered = startField('remediations')?.item ?? null;

    expect(kind).toMatchObject({
      type: 'enum',
      options: expect.arrayContaining(['file.read', 'shell']),
    });
    expect(offered).toMatchObject({
      type: 'enum',
      options: expect.arrayContaining(['retry', 'stop', 'skipItem', 'resumeFrom']),
    });
    const options = offered === null ? [] : offered.options;
    expect(new Set(options).size).toBe(options.length);
  });

  it('keys the words of a dotted field name as one segment', () => {
    expect(textKeyOf('session.origin')).toBe('sessionOrigin');
    expect(textKeyOf('timeout')).toBe('timeout');
  });

  it('keeps the steps of a container as steps, never a map, and a fallback with its fixed ways', () => {
    const each = catalogue.list().find((entry) => entry.action === 'foreach');

    expect(each?.fields.find((field) => field.name === 'steps')).toMatchObject({
      type: 'steps',
      entry: null,
    });
    expect(startField('onExhausted')).toMatchObject({
      type: 'fallback',
      options: ['fail', 'continue'],
    });
  });

  it('stops following an object past its depth — the field is then edited as text', () => {
    const schema = formatSchema();
    const defs = schema['$defs'] as Record<string, Node>;
    const deep = (level: number): Node =>
      level === 0 ? { type: 'string' } : { type: 'object', properties: { inner: deep(level - 1) } };
    defs['deep'] = {
      type: 'object',
      properties: { action: { const: 'probe.deep' }, outer: deep(5) },
    };
    (defs['step'] as { oneOf: Node[] }).oneOf.push({ $ref: '#/$defs/deep' });

    const outer = actionShapesOf(schema)
      .find((shape) => shape.action === 'probe.deep')
      ?.fields.find((field) => field.name === 'outer');
    const fourth = outer?.children[0]?.children[0]?.children[0];

    expect(outer?.type).toBe('object');
    expect(fourth).toMatchObject({ type: 'object', children: [] });
  });
});
