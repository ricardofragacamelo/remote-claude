import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { TEMPLATE_IDS, WORKFLOW_TEMPLATES, WorkflowTemplates } from '@application/workflow';
import type { TemplateParams, TemplateRunRequest } from '@application/workflow';
import { EngineCapabilityUnavailableError } from '@domain/engine';
import {
  WorkflowFolderNotAllowedError,
  WorkflowInputsInvalidError,
  WorkflowTemplateUnknownError,
} from '@domain/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { chainedHarness } from '../../../support/workflow/chained-harness';
import { BARE_CAPABILITIES, rawOf } from '../../../support/workflow/workflows';
import { settle } from '../../../support/workflow/engine-harness';

const PARAMS: TemplateParams = {
  workspace: '/home/user/project',
  autonomy: 'balanced',
  budgetUsd: 30,
  timeout: '12h',
  engine: null,
  model: null,
  effort: null,
  commit: 'perItem',
};

const locale = (name: string) =>
  JSON.parse(
    readFileSync(
      path.resolve(import.meta.dirname, `../../../../../web/src/shared/i18n/locales/${name}.json`),
      'utf8',
    ),
  ) as Record<string, unknown>;

/** The text at the dotted [key] of a catalogue. */
function textAt(catalogue: Record<string, unknown>, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      catalogue,
    );
}

type Raw = Record<string, Record<string, unknown>>;

describe('the models of the product — plan 34, B-27', () => {
  it('pass the schema and the validation, in every profile and with or without a budget — S-162', async () => {
    const h = chainedHarness();
    for (const template of WORKFLOW_TEMPLATES.values()) {
      for (const autonomy of ['supervised', 'balanced', 'autonomous'] as const) {
        for (const budgetUsd of [30, null]) {
          const check = await h.validator.check(
            template.text({ ...PARAMS, autonomy, budgetUsd, engine: 'claude' }),
            WORKFLOW_OWNER,
          );
          expect({ id: template.id, errors: check.errors }).toEqual({
            id: template.id,
            errors: [],
          });
        }
      }
    }
  });

  it('write the agent chosen — engine, model, effort — at the top, for every session of the run, and nothing when none is (ADR-034)', async () => {
    const h = chainedHarness();
    for (const template of WORKFLOW_TEMPLATES.values()) {
      const chosen = template.text({ ...PARAMS, engine: 'claude', model: 'opus', effort: 'high' });
      const check = await h.validator.check(chosen, WORKFLOW_OWNER);

      expect(check.errors).toEqual([]);
      expect(rawOf(chosen)).toMatchObject({ engine: 'claude', model: 'opus', effort: 'high' });
      expect(rawOf(template.text(PARAMS))).not.toHaveProperty('model');
      expect(rawOf(template.text(PARAMS))).not.toHaveProperty('effort');
    }
  });

  it('say every text a person reads as a key, in both languages, naming no engine — S-163', () => {
    const catalogues = [locale('en'), locale('pt-BR')];
    for (const template of WORKFLOW_TEMPLATES.values()) {
      const keys = [
        template.titleKey,
        template.descriptionKey,
        ...template.inputs.map((input) => input.labelKey),
        ...(template.text(PARAMS).match(/workflow\.template\.[A-Za-z.]+/g) ?? []),
      ];
      for (const catalogue of catalogues) {
        for (const key of keys) {
          const text = textAt(catalogue, key);
          expect({ key, text: typeof text }).toEqual({ key, text: 'string' });
          expect(String(text)).not.toMatch(/claude/i);
        }
      }
    }
  });

  it('batches by a list, until done by a repeat, a work item by a planner — all with preflight, verify, three fixes and a diagnosis — S-165', () => {
    const shapes = TEMPLATE_IDS.map((id) => {
      const steps = rawOf(WORKFLOW_TEMPLATES.get(id)?.text(PARAMS) ?? '')['steps'] as Raw;
      const loop = Object.values(steps).find((step) => step['steps'] !== undefined) ?? {};
      const inner = loop['steps'] as Raw;
      return {
        id,
        top: Object.keys(steps),
        loop: loop['action'],
        fix: inner['fix']?.['maxVisits'],
        inner: Object.keys(inner),
      };
    });

    expect(shapes).toEqual([
      {
        id: 'batches',
        top: ['preflight', 'each'],
        loop: 'foreach',
        fix: 3,
        inner: ['implement', 'check', 'fix', 'diagnose'],
      },
      {
        id: 'untilDone',
        top: ['preflight', 'loop'],
        loop: 'repeat',
        fix: 3,
        inner: ['implement', 'check', 'fix', 'diagnose'],
      },
      {
        id: 'workItem',
        top: ['preflight', 'plan', 'approve', 'each'],
        loop: 'foreach',
        fix: 3,
        inner: ['implement', 'check', 'fix', 'diagnose'],
      },
    ]);
  });
});

describe('running a model, and customising it — plan 34, B-28, B-29', () => {
  function templates(h = chainedHarness()) {
    const allowed = {
      allowed: (folder: string) => Promise.resolve(folder.startsWith('/home/user')),
    };
    return {
      h,
      templates: new WorkflowTemplates(
        h.workflows,
        h.runs,
        h.validator,
        h.definitions,
        h.admission,
        h.installation,
        allowed,
        h.ids,
        h.clock,
        { record: () => Promise.resolve() },
      ),
    };
  }

  const request: TemplateRunRequest = {
    inputs: { spec: 'specs/a.md', batches: ['fase 1', 'fase 2'] },
    workspace: '/home/user/project',
    autonomy: 'balanced',
    budgetUsd: 10,
  };

  it('lists the three, with what the engine lets them do — S-167, S-166', () => {
    const { templates: catalogue } = templates();
    const views = catalogue.catalogue();

    expect(views.map((view) => [view.id, view.available, view.budgetRequired])).toEqual([
      ['batches', true, true],
      ['untilDone', true, true],
      ['workItem', true, true],
    ]);
    expect(
      catalogue.catalogue('bare').every((view) => !view.available && !view.budgetRequired),
    ).toBe(true);
  });

  it('starts a run in a workflow the user never sees, its spec inside the folder — S-168, S-164', async () => {
    const { h, templates: models } = templates();
    const started = await models.start(WORKFLOW_OWNER, 'batches', request, null, 'web');
    const run = await h.read(started.runId as string);

    expect(run.inputs['spec']).toBe('/home/user/project/specs/a.md');
    expect(run.workflowName).toBe('workflow.template.batchesTitle');
    expect(await h.workflows.list(WORKFLOW_OWNER)).toEqual([]);
    const carrier = await h.workflows.findTemplate(WORKFLOW_OWNER, 'batches');
    expect(carrier?.active).toBeNull();

    // Another folder is another text: the next version of the same workflow, never listed.
    await models.start(
      WORKFLOW_OWNER,
      'batches',
      { ...request, workspace: '/home/user/b' },
      null,
      'mobile',
    );
    const carried = await h.workflows.findTemplate(WORKFLOW_OWNER, 'batches');
    expect(carried?.id).toBe(carrier?.id);
    expect(carried?.latest.number).toBe(2);
    expect(await h.workflows.list(WORKFLOW_OWNER)).toEqual([]);
  });

  it('the same request with the same key is the same run — S-173', async () => {
    const { templates: models } = templates();
    const first = await models.start(
      WORKFLOW_OWNER,
      'workItem',
      { ...request, inputs: { item: 'x' } },
      'k-1',
      'web',
    );
    const again = await models.start(
      WORKFLOW_OWNER,
      'workItem',
      { ...request, inputs: { item: 'x' } },
      'k-1',
      'web',
    );

    expect(again.runId).toBe(first.runId);
  });

  it('refuses a model it does not have, an engine without structured output, a folder not allowed — S-169, S-166, S-172', async () => {
    const { templates: models } = templates();

    await expect(models.start(WORKFLOW_OWNER, 'nope', request, null, 'web')).rejects.toThrow(
      WorkflowTemplateUnknownError,
    );
    await expect(
      models.start(WORKFLOW_OWNER, 'batches', { ...request, engine: 'bare' }, null, 'web'),
    ).rejects.toThrow(EngineCapabilityUnavailableError);
    await expect(
      models.start(WORKFLOW_OWNER, 'batches', { ...request, workspace: '/etc' }, null, 'web'),
    ).rejects.toThrow(WorkflowFolderNotAllowedError);
    await expect(
      models.start(
        WORKFLOW_OWNER,
        'batches',
        { ...request, inputs: { ...request.inputs, spec: '../x' } },
        null,
        'web',
      ),
    ).rejects.toThrow(WorkflowInputsInvalidError);
  });

  it('offers a budget and a time, and holds what was written to the ceilings — S-170, S-171', async () => {
    const { templates: models } = templates();
    const refused = (change: Partial<TemplateRunRequest>) =>
      models.start(WORKFLOW_OWNER, 'batches', { ...request, ...change }, null, 'web');

    await expect(refused({ budgetUsd: -1 })).rejects.toMatchObject({
      details: [{ field: 'budgetUsd', rule: 'positive' }],
    });
    await expect(refused({ timeout: '48h1m' })).rejects.toMatchObject({
      details: [{ field: 'timeout', rule: 'aboveCeiling' }],
    });
    await expect(refused({ timeout: 'soon' })).rejects.toMatchObject({
      details: [{ field: 'timeout', rule: 'duration' }],
    });
    await expect(refused({ timeout: '48h' })).resolves.toMatchObject({ held: false });
  });

  it('customises a model into a workflow of the user’s, inactive, in their words, named apart — S-174, S-175', async () => {
    const { h, templates: models } = templates();
    const texts = {
      'workflow.template.batchesTitle': 'Em lotes',
      'workflow.template.inputSpec': 'Spec',
    };
    const first = await models.customize(WORKFLOW_OWNER, 'batches', request, texts);
    const second = await models.customize(WORKFLOW_OWNER, 'batches', request, texts);

    expect([first.name, second.name]).toEqual(['Em lotes', 'Em lotes (2)']);
    expect(first.active).toBeNull();
    expect(first.latest.origin).toBe('template');
    expect(first.latest.source).toContain('label: Spec');
    expect(first.latest.source).toContain('description: workflow.template.batchesDescription');
    expect(
      (await h.workflows.list(WORKFLOW_OWNER)).map((workflow) => workflow.name).sort(),
    ).toEqual(['Em lotes', 'Em lotes (2)']);
  });

  it('the work item asks for its batches in a decision a client translates by its keys (D-77)', async () => {
    const { h, templates: models } = templates();
    h.git.changes = [];
    const started = await models.start(
      WORKFLOW_OWNER,
      'workItem',
      { ...request, inputs: { item: 'anexos' } },
      null,
      'web',
    );
    await h.executor.advance(started.runId as string);
    await settle();
    await h.turn(started.runId as string, 'S1', { structured: { batches: ['a', 'b'] } });

    expect(h.desk.opened.at(-1)).toMatchObject({
      titleKey: 'workflow.template.workItemApproveTitle',
      questions: [{ kind: 'list', promptKey: 'workflow.template.workItemApprovePrompt' }],
    });
  });

  it('on an engine that says no cost asks for no budget, and holds one given to the ceiling', async () => {
    const h = chainedHarness();
    const free = { ...BARE_CAPABILITIES, structuredOutput: true };
    const installation = {
      ...h.installation,
      ceilings: { ...h.installation.ceilings, maxCostUsd: 20 },
      engines: () => new Map([['free', free]]),
      defaultEngine: () => 'free',
    };
    const models = new WorkflowTemplates(
      h.workflows,
      h.runs,
      h.validator,
      h.definitions,
      h.admission,
      installation,
      { allowed: () => Promise.resolve(true) },
      h.ids,
      h.clock,
    );

    expect(models.catalogue().every((view) => view.available && !view.budgetRequired)).toBe(true);
    await expect(
      models.start(
        WORKFLOW_OWNER,
        'untilDone',
        { ...request, budgetUsd: null, inputs: { spec: 'a.md' } },
        null,
        'web',
      ),
    ).resolves.toMatchObject({ held: false });
    await expect(
      models.start(
        WORKFLOW_OWNER,
        'untilDone',
        { ...request, budgetUsd: 21, inputs: { spec: 'a.md' }, workspace: '/home/user/b' },
        null,
        'web',
      ),
    ).rejects.toMatchObject({ details: [{ field: 'budgetUsd', rule: 'aboveCeiling' }] });
    await expect(
      models.start(
        WORKFLOW_OWNER,
        'untilDone',
        { ...request, inputs: { spec: 7 }, workspace: '/home/user/c' },
        null,
        'web',
      ),
    ).rejects.toThrow(WorkflowInputsInvalidError);
    const named = await models.customize(WORKFLOW_OWNER, 'untilDone', request, {});
    expect(named.name).toBe('workflow.template.untilDoneTitle');
  });
});
