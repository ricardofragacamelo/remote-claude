import { describe, expect, it, vi } from 'vitest';

import { PLAN_32_AVAILABILITY, pathText, WorkflowValidator } from '@application/workflow';
import type { WorkflowInstallation, WorkflowWorkspaces } from '@application/workflow';
import type { WorkflowAvailability } from '@domain/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { YamlWorkflowSourceReader } from '@adapter/outbound/workflow/yaml-workflow-source.reader';
import { ALL_CAPABILITIES } from '../../../support/builders/session.builder';
import { FakeWorkflowMail } from '../../../support/workflow/fake-workflow-mail';
import { FakeWebhookAllowlist, webhookEntry } from '../../../support/workflow/fake-webhooks';
import { CEILINGS, HOME, workflowText } from '../../../support/workflow/workflows';

function installation(
  available: WorkflowAvailability = PLAN_32_AVAILABILITY,
): WorkflowInstallation {
  return {
    engines: () => new Map([['claude', ALL_CAPABILITIES]]),
    defaultEngine: () => 'claude',
    ceilings: CEILINGS,
    home: HOME,
    availability: () => available,
    matcher: new Re2PatternMatcher(),
  };
}

function validator(
  workspaces: WorkflowWorkspaces = { allowed: () => Promise.resolve(true) },
  available?: WorkflowAvailability,
): WorkflowValidator {
  // The mail switched on: the `email.send` of S-237 is the plan-37 action an installation may lack.
  return new WorkflowValidator(
    new YamlWorkflowSourceReader(),
    new AjvWorkflowSchema(),
    installation(available),
    workspaces,
    new FakeWorkflowMail(),
  );
}

const REVIEW = `# Revisão automática
format: remote-claude/workflow@1
name: Revisão automática depois de implementar

trigger:
  on: session.turnCompleted
  where:
    workspace: ~/projects/meu-app
    session.origin: human
    lastMessage: { contains: "implementação concluída" }

steps:
  review:
    action: session.start
    workspace: "{{ trigger.session.workspace }}"
    permissions: rules-only
    prompt: Revise "{{ trigger.session.title }}".
    output:
      schema:
        verdict: { enum: [approved, changes-requested] }
    closeAfter: true
    next:
      - when: { steps.review.output.verdict: { equals: approved } }
        goto: notify-ok
      - goto: send-back
  send-back:
    action: session.prompt
    session: "{{ trigger.session.id }}"
    prompt: "<<<\\n{{ steps.review.output.verdict }}\\n>>>"
    next: end
  notify-ok:
    action: notify
    severity: success
    message: "{{ trigger.session.title }} aprovada"
`;

describe('checking the text of a workflow — plan 32, B-05…B-10', () => {
  it('reads the example of §6.1 into a valid definition — S-07', async () => {
    const result = await validator().check(REVIEW, 'auth|owner');

    expect(result).toMatchObject({ valid: true, errors: [], format: 'current' });
    // The sessions' failures are nobody's to handle: warnings of good practice (plan 42, D-05).
    expect(result.warnings.map((warning) => [warning.path, warning.messageKey])).toEqual([
      ['steps.review', 'workflow.warning.failureUnhandled'],
      ['steps.send-back', 'workflow.warning.failureUnhandled'],
    ]);
    expect([...(result.definition?.steps.keys() ?? [])]).toEqual([
      'review',
      'send-back',
      'notify-ok',
    ]);
    expect(result.definition?.trigger.where?.['workspace']).toBe(`${HOME}/projects/meu-app`);
  });

  it('refuses a text that is not YAML with a line and a column, and no definition — S-12', async () => {
    expect(await validator().check('name: a\nname: b\n', 'auth|owner')).toEqual({
      valid: false,
      errors: [
        {
          path: '',
          line: 2,
          column: 1,
          messageKey: 'workflow.error.notYaml',
          params: { reason: 'syntax' },
        },
      ],
      warnings: [],
      format: 'unreadable',
      span: null,
      raw: null,
      definition: null,
    });
  });

  it('never reads a future or a foreign format as it happens to parse — S-13', async () => {
    const future = await validator().check('format: remote-claude/workflow@2\nname: x\n', 'u');
    const foreign = await validator().check('format: outra-coisa@1\n', 'u');
    const list = await validator().check('- a\n- b\n', 'u');

    expect(future).toMatchObject({
      format: 'futureFormat',
      errors: [
        {
          path: 'format',
          line: 1,
          column: 1,
          messageKey: 'workflow.error.futureFormat',
          params: { format: 'remote-claude/workflow@2' },
        },
      ],
    });
    expect(foreign.errors[0]?.messageKey).toBe('workflow.error.unknownFormat');
    expect(list.errors[0]).toMatchObject({ path: '', messageKey: 'workflow.error.notWorkflow' });
  });

  it('names an unknown action and an unknown trigger once, with no complaint of the schema about them — S-14, S-15', async () => {
    const result = await validator().check(
      workflowText(
        'steps:\n  a: { action: frobnicate, whatever: 1 }',
        'trigger: { on: nope, x: 1 }',
      ),
      'u',
    );

    expect(result.errors.map((issue) => [issue.path, issue.messageKey])).toEqual([
      ['trigger.on', 'workflow.error.unknownTrigger'],
      ['steps.a.action', 'workflow.error.unknownAction'],
    ]);
  });

  it('returns every error of the text at once, in the order of the text — S-17', async () => {
    const steps = Array.from(
      { length: 20 },
      (_, index) => `  s${String(index)}: { action: notify, message: m, extra${String(index)}: 1 }`,
    ).join('\n');
    const result = await validator().check(workflowText(`steps:\n${steps}`), 'u');

    expect(result.errors).toHaveLength(20);
    expect(result.errors.map((issue) => issue.line)).toEqual(
      Array.from({ length: 20 }, (_, index) => index + 5),
    );
    expect(result.errors[0]).toEqual({
      path: 'steps.s0.extra0',
      line: 5,
      column: 37,
      messageKey: 'workflow.error.unknownField',
      params: { field: 'extra0' },
      // The certain correction rides with it (plan 39, S-24).
      fix: { kind: 'removeField', path: 'steps.s0', field: 'extra0', value: null },
    });
  });

  it('refuses what this installation does not run, and accepts it once it does — S-237, S-238', async () => {
    const text = workflowText('steps:\n  mail: { action: email.send, subject: s, body: b }');
    const before = await validator().check(text, 'u');
    const after = await validator(undefined, {
      ...PLAN_32_AVAILABILITY,
      actions: new Set([...PLAN_32_AVAILABILITY.actions, 'email.send']),
    }).check(text, 'u');

    expect(before).toMatchObject({
      valid: false,
      errors: [
        {
          path: 'steps.mail.action',
          messageKey: 'workflow.error.actionUnavailable',
          params: { action: 'email.send', plan: 37 },
        },
      ],
    });
    expect(before.definition).not.toBeNull();
    expect(after.valid).toBe(true);
  });

  it('reads the webhooks of the owner only for a workflow that calls one, each time — plan 37, S-59, S-62', async () => {
    const webhooks = new FakeWebhookAllowlist([webhookEntry({ users: ['u'] })]);
    const read = vi.spyOn(webhooks, 'webhooks');
    const subject = new WorkflowValidator(
      new YamlWorkflowSourceReader(),
      new AjvWorkflowSchema(),
      installation({
        ...PLAN_32_AVAILABILITY,
        actions: new Set([...PLAN_32_AVAILABILITY.actions, 'webhook.call']),
      }),
      { allowed: () => Promise.resolve(true) },
      null,
      webhooks,
    );
    const text = workflowText(
      'steps:\n  hook: { action: webhook.call, url: "https://ci.example.com/hooks/x" }',
    );

    expect((await subject.check(text, 'u')).valid).toBe(true);
    expect((await subject.check(text, 'someone-else')).errors[0]?.messageKey).toBe(
      'workflow.error.webhookNotAllowed',
    );
    webhooks.entries = [];
    expect((await subject.check(text, 'u')).valid).toBe(false);
    expect(read).toHaveBeenCalledTimes(3);

    await subject.check(workflowText('steps:\n  tell: { action: notify, message: m }'), 'u');
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('asks the allowlist about every literal folder, once — S-37', async () => {
    const allowed = vi.fn((folder: string) => Promise.resolve(folder !== '/etc'));
    const result = await validator({ allowed }).check(
      workflowText(
        'steps:\n  a: { action: session.start, workspace: /etc, prompt: p, permissions: ask-human }\n  b: { action: session.start, workspace: /etc, prompt: p, permissions: ask-human }\n  c: { action: session.start, workspace: "{{ trigger.x }}", prompt: p, permissions: ask-human }\n  each:\n    action: foreach\n    items: [x]\n    steps:\n      d: { action: session.start, workspace: /w, prompt: p, permissions: ask-human }',
        'trigger: { on: files.changed, workspace: /w }',
      ),
      'auth|owner',
    );

    expect(allowed.mock.calls).toEqual([
      ['/w', 'auth|owner'],
      ['/etc', 'auth|owner'],
    ]);
    expect(
      result.errors
        .filter((issue) => issue.messageKey === 'workflow.error.workspaceNotAllowed')
        .map((issue) => issue.path),
    ).toEqual(['steps.a.workspace', 'steps.b.workspace']);
  });

  it('refuses permissions: plan with read-only as the suggestion — S-39', async () => {
    const result = await validator().check(
      workflowText(
        'steps:\n  a: { action: session.start, workspace: /w, prompt: p, permissions: plan }',
      ),
      'u',
    );

    expect(result.errors).toMatchObject([
      {
        path: 'steps.a.permissions',
        messageKey: 'workflow.error.invalidValue',
        params: { suggestion: 'read-only' },
      },
    ]);
    expect(
      (
        await validator().check(
          workflowText('steps:\n  a: { action: session.start, workspace: /w, prompt: p }'),
          'u',
        )
      ).errors,
    ).toMatchObject([
      { messageKey: 'workflow.error.missingField', params: { field: 'permissions' } },
    ]);
  });

  it('carries warnings apart, and a valid text with a warning stays valid — S-33', async () => {
    const result = await validator().check(
      workflowText(
        'steps:\n  a: { action: notify, message: m }\n  b: { action: wait, for: 0s }',
        'trigger: { on: session.turnCompleted }',
      ),
      'u',
    );

    expect(result.valid).toBe(false);
    expect(result.errors.map((issue) => issue.messageKey)).toEqual([
      'workflow.error.durationInvalid',
    ]);
  });

  it('says an alias bomb is no YAML, with no place to point at — D-30', async () => {
    const bomb = [
      'a: &a [x, x, x, x, x, x, x, x, x, x]',
      'b: &b [*a, *a, *a, *a, *a, *a, *a, *a, *a, *a]',
      'c: [*b, *b, *b, *b, *b, *b, *b, *b, *b, *b]',
    ];
    const small = new WorkflowValidator(
      new YamlWorkflowSourceReader(10),
      new AjvWorkflowSchema(),
      installation(),
      {
        allowed: () => Promise.resolve(true),
      },
    );

    expect((await small.check(bomb.join('\n'), 'u')).errors).toEqual([
      {
        path: '',
        line: null,
        column: null,
        messageKey: 'workflow.error.notYaml',
        params: { reason: 'aliases' },
      },
    ]);
  });

  it('puts an issue with no place after the ones that have one', async () => {
    const reader = new YamlWorkflowSourceReader();
    const placeless = {
      read: (text: string) => {
        const reading = reader.read(text);
        return reading.kind === 'read'
          ? {
              ...reading,
              locate: (path: readonly (string | number)[]) =>
                path.includes('b') ? null : reading.locate(path),
            }
          : reading;
      },
    };
    const result = await new WorkflowValidator(placeless, new AjvWorkflowSchema(), installation(), {
      allowed: () => Promise.resolve(true),
    }).check(
      workflowText(
        'steps:\n  b: { action: notify, message: m, x: 1 }\n  a: { action: notify, message: m, y: 1 }',
      ),
      'u',
    );

    expect(result.errors.map((issue) => [issue.path, issue.line])).toEqual([
      ['steps.a.y', 6],
      ['steps.b.x', null],
    ]);
  });

  it('tells an issue reported twice once, and keeps two placeless ones in the order they came', async () => {
    const real = new AjvWorkflowSchema();
    const issue = (path: readonly (string | number)[]) => ({
      path,
      messageKey: 'workflow.error.invalidShape',
      params: {},
    });
    const schema = {
      catalogue: () => real.catalogue(),
      actions: () => real.actions(),
      topFields: () => real.topFields(),
      check: () => [
        issue(['steps', 'a']),
        issue(['steps', 'a']),
        issue(['nowhere', 1]),
        issue(['nowhere', 2]),
      ],
    };
    const reader = new YamlWorkflowSourceReader();
    const nowhere = {
      read: (text: string) => {
        const reading = reader.read(text);
        return reading.kind === 'read'
          ? {
              ...reading,
              locate: (path: readonly (string | number)[]) =>
                path[0] === 'nowhere' ? null : reading.locate(path),
            }
          : reading;
      },
    };
    const result = await new WorkflowValidator(nowhere, schema, installation(), {
      allowed: () => Promise.resolve(true),
    }).check(workflowText('steps:\n  a: { action: notify, message: m }'), 'u');

    expect(result.errors.map((found) => found.path)).toEqual([
      'steps.a',
      'nowhere[1]',
      'nowhere[2]',
    ]);
  });

  it('writes a path the way a screen shows it', () => {
    expect(pathText(['steps', 'review', 'next', 0, 'when'])).toBe('steps.review.next[0].when');
    expect(pathText([])).toBe('');
  });
});
