import { describe, expect, it } from 'vitest';

import {
  outlineOf,
  PLAN_32_AVAILABILITY,
  WorkflowDefinitions,
  WorkflowValidator,
} from '@application/workflow';
import type { WorkflowInstallation } from '@application/workflow';
import type { WorkflowAvailability } from '@domain/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { ALL_CAPABILITIES } from '../../../support/builders/session.builder';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  workflowSource,
} from '../../../support/builders/workflow.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryWorkflowRepository } from '../../../support/fakes/in-memory-workflow.repository';
import { FakeWorkflowMail } from '../../../support/workflow/fake-workflow-mail';
import { CEILINGS, HOME } from '../../../support/workflow/workflows';

class Counter {
  private n = 0;
  next(): string {
    this.n += 1;
    return `id-${String(this.n)}`;
  }
}

function definitions(available: { current: WorkflowAvailability }) {
  const installation: WorkflowInstallation = {
    engines: () => new Map([['claude', ALL_CAPABILITIES]]),
    defaultEngine: () => 'claude',
    ceilings: CEILINGS,
    home: HOME,
    availability: () => available.current,
    matcher: new Re2PatternMatcher(),
  };
  const repository = new InMemoryWorkflowRepository();
  const validator = new WorkflowValidator(
    new YamlWorkflowSourceReader(),
    new AjvWorkflowSchema(),
    installation,
    {
      allowed: () => Promise.resolve(true),
    },
    new FakeWorkflowMail(),
  );
  return {
    repository,
    use: new WorkflowDefinitions(
      repository,
      validator,
      new Counter(),
      new FixedClock(WORKFLOW_NOW),
    ),
  };
}

const MAIL = `format: remote-claude/workflow@1\nname: Mandar\ntrigger: { on: manual }\nsteps:\n  mail: { action: email.send, subject: s, body: b }\n`;

describe('the definitions of the workflows — plan 32, B-14', () => {
  it('activates a version saved invalid only for what this installation lacked, once it has it — S-238', async () => {
    const available = { current: PLAN_32_AVAILABILITY };
    const { use } = definitions(available);
    const workflow = await use.create(WORKFLOW_OWNER, MAIL);

    expect(workflow.latest.valid).toBe(false);
    await expect(
      use.activate(workflow.id, WORKFLOW_OWNER, 1, workflow.latest.contentHash),
    ).rejects.toMatchObject({
      code: 'WORKFLOW_INVALID',
    });

    available.current = {
      ...PLAN_32_AVAILABILITY,
      actions: new Set([...PLAN_32_AVAILABILITY.actions, 'email.send']),
    };
    const active = await use.activate(workflow.id, WORKFLOW_OWNER, 1, workflow.latest.contentHash);
    expect(active.active).toMatchObject({
      version: 1,
      activatedBy: WORKFLOW_OWNER,
      activatedAt: WORKFLOW_NOW,
    });
  });

  it('answers a missing workflow or version as not found, and a stranger’s the same — S-59', async () => {
    const { use } = definitions({ current: PLAN_32_AVAILABILITY });
    const workflow = await use.create(WORKFLOW_OWNER, workflowSource());

    await expect(use.read('nope', WORKFLOW_OWNER)).rejects.toMatchObject({
      code: 'WORKFLOW_NOT_FOUND',
    });
    await expect(use.read(workflow.id, 'auth|stranger')).rejects.toMatchObject({
      code: 'WORKFLOW_NOT_FOUND',
    });
    await expect(use.version(workflow.id, WORKFLOW_OWNER, 4)).rejects.toMatchObject({
      code: 'WORKFLOW_NOT_FOUND',
    });
  });

  it('carries the import origin and the file name into the version', async () => {
    const { use } = definitions({ current: PLAN_32_AVAILABILITY });
    const workflow = await use.create(WORKFLOW_OWNER, workflowSource(), 'import', 'avisar.yaml');

    expect(workflow.latest).toMatchObject({
      origin: 'import',
      importedFileName: 'avisar.yaml',
      createdBy: WORKFLOW_OWNER,
    });
    await expect(use.create(WORKFLOW_OWNER, '- a', 'import', 'list.yaml')).rejects.toMatchObject({
      code: 'WORKFLOW_IMPORT_UNSUPPORTED',
      params: { reason: 'notWorkflow', fileName: 'list.yaml' },
    });
  });

  it('lists with the switch and what it holds, and removes', async () => {
    const { use, repository } = definitions({ current: PLAN_32_AVAILABILITY });
    const workflow = await use.create(WORKFLOW_OWNER, workflowSource());
    repository.held = 3;

    expect(await use.setPaused(WORKFLOW_OWNER, true)).toEqual({ paused: true, held: 3 });
    expect(await use.list(WORKFLOW_OWNER)).toMatchObject({
      paused: true,
      held: 3,
      items: [{ id: workflow.id }],
    });
    await use.remove(workflow.id, WORKFLOW_OWNER);
    expect((await use.list(WORKFLOW_OWNER)).items).toEqual([]);
  });
});

describe('the outline of a version — S-58', () => {
  it('draws the trigger, the inputs with their defaults as text, and the steps', () => {
    expect(
      outlineOf({
        valid: true,
        parsed: {
          trigger: { on: 'manual' },
          inputs: {
            spec: { type: 'path', label: 'Spec', required: true, example: 'specs/' },
            batches: { type: 'list', label: 'Lotes', default: ['a'], options: ['a', 'b'] },
            note: { type: 'text', label: 'Nota', default: 'oi' },
          },
          steps: { tell: { action: 'notify' } },
        },
      }),
    ).toEqual({
      trigger: 'manual',
      inputs: [
        {
          name: 'spec',
          type: 'path',
          label: 'Spec',
          defaultValue: null,
          options: [],
          mandatory: true,
          example: 'specs/',
        },
        {
          name: 'batches',
          type: 'list',
          label: 'Lotes',
          defaultValue: '["a"]',
          options: ['a', 'b'],
          mandatory: false,
          example: null,
        },
        {
          name: 'note',
          type: 'text',
          label: 'Nota',
          defaultValue: 'oi',
          options: [],
          mandatory: false,
          example: null,
        },
      ],
      steps: [{ name: 'tell', action: 'notify' }],
    });
    expect(outlineOf({ valid: false, parsed: {} })).toBeNull();
    expect(outlineOf({ valid: true, parsed: null })).toBeNull();
  });
});
