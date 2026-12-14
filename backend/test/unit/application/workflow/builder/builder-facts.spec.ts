import { describe, expect, it } from 'vitest';

import { BuilderFactsReader, templatesFor, WorkflowActionCatalogue } from '@application/workflow';
import type { BuilderModels } from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { WORKFLOW_OWNER } from '../../../../support/builders/workflow.builder';
import { chainedHarness } from '../../../../support/workflow/chained-harness';
import { graphInstallation } from '../../../../support/workflow/graph-tools';

const schema = new AjvWorkflowSchema();

function reader(models: BuilderModels): BuilderFactsReader {
  return new BuilderFactsReader(
    schema,
    new WorkflowActionCatalogue(schema, graphInstallation(['session.start', 'notify'])),
    models,
  );
}

describe('what the first turn is gathered from — plan 38, B-07', () => {
  it('reads the schema, the actions, the models of the product, the models and the profiles — S-23', async () => {
    const asked: string[] = [];
    const facts = await reader({
      list: (userId, workspace) => {
        asked.push(`${userId} ${workspace}`);
        return Promise.resolve([{ value: 'm1', displayName: 'Model one' }]);
      },
    }).read({ userId: 'u1', workspace: '/home/someone/app', locale: 'pt-BR' });

    expect(asked).toEqual(['u1 /home/someone/app']);
    expect(facts.locale).toBe('pt-BR');
    expect(facts.schema).toBe(schema.source());
    expect(facts.actions.find((action) => action.action === 'notify')).toMatchObject({
      available: true,
      fields: expect.arrayContaining([
        expect.objectContaining({ name: 'message', required: true }),
      ]),
    });
    expect(facts.actions.find((action) => action.action === 'webhook.call')?.available).toBe(false);
    expect(facts.templates.map((template) => template.id)).toEqual([
      'batches',
      'untilDone',
      'workItem',
    ]);
    expect(facts.models).toEqual([{ value: 'm1', displayName: 'Model one' }]);
    expect(facts.profiles).toEqual(['supervised', 'balanced', 'autonomous']);
  });

  it('goes without the models when the engine does not list them — S-29', async () => {
    const facts = await reader({ list: () => Promise.resolve(null) }).read({
      userId: 'u1',
      workspace: '/w',
      locale: 'en',
    });

    expect(facts.models).toBeNull();
  });

  it('carries every model of the product whole and valid, for the folder of the conversation — S-24', async () => {
    const h = chainedHarness();

    for (const template of templatesFor('/home/user/project')) {
      expect(template.text).toContain('workspace: "/home/user/project"');
      const check = await h.validator.check(template.text, WORKFLOW_OWNER);
      expect({ id: template.id, errors: check.errors }).toEqual({ id: template.id, errors: [] });
    }
  });
});
