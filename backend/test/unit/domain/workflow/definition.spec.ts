import { describe, expect, it } from 'vitest';

import {
  checkAvailability,
  DEFAULT_LIMITS,
  formatOf,
  resolveLimits,
  WORKFLOW_FORMAT,
} from '@domain/workflow';
import type { WorkflowAvailability, WorkflowCatalogue } from '@domain/workflow';
import {
  CEILINGS,
  definitionOf,
  HOME,
  keysOf,
  rawOf,
  workflowText,
} from '../../../support/workflow/workflows';

describe('the format of a text, read before anything — S-13', () => {
  it('knows its own, a future one, another one, none, and what is no map', () => {
    expect(formatOf({ format: WORKFLOW_FORMAT })).toBe('current');
    expect(formatOf({ format: 'remote-claude/workflow@2' })).toBe('futureFormat');
    expect(formatOf({ format: 'outra-coisa@1' })).toBe('unknownFormat');
    expect(formatOf({ format: 'remote-claude/workflow@0' })).toBe('unknownFormat');
    expect(formatOf({ format: 3 })).toBe('unknownFormat');
    expect(formatOf({ name: 'x' })).toBe('missing');
    expect(formatOf(['a'])).toBe('notWorkflow');
    expect(formatOf('texto')).toBe('notWorkflow');
  });
});

describe('the limits — plan 32, B-10', () => {
  it('takes the defaults when the text says nothing, with no limit of time nor of cost — S-40, S-260', () => {
    expect(resolveLimits(undefined, CEILINGS)).toEqual({ limits: DEFAULT_LIMITS, issues: [] });
    expect(DEFAULT_LIMITS).toEqual({
      maxDepth: 3,
      maxRunsPerHour: 10,
      timeoutMs: null,
      maxCostUsd: null,
      maxSessions: 10,
      concurrency: 'skip',
      maxParallel: 3,
      maxIterations: 10,
    });
  });

  it('accepts a limit at its ceiling and refuses one above — S-41', () => {
    expect(resolveLimits({ maxSessions: 200 }, CEILINGS).issues).toEqual([]);
    expect(resolveLimits({ maxSessions: 201 }, CEILINGS).issues).toEqual([
      {
        path: ['limits', 'maxSessions'],
        messageKey: 'workflow.error.aboveCeiling',
        params: { field: 'maxSessions', ceiling: 200 },
      },
    ]);
    expect(keysOf(resolveLimits({ timeout: '49h' }, CEILINGS).issues)).toEqual([
      'workflow.error.aboveCeiling',
    ]);
    expect(keysOf(resolveLimits({ timeout: '0s' }, CEILINGS).issues)).toEqual([
      'workflow.error.durationInvalid',
    ]);
    expect(
      keysOf(resolveLimits({ maxCostUsd: 30 }, { ...CEILINGS, maxCostUsd: 20 }).issues),
    ).toEqual(['workflow.error.aboveCeiling']);
    expect(resolveLimits({ maxCostUsd: 30 }, CEILINGS).issues).toEqual([]);
  });

  it('takes any duration when the installation sets no ceiling of time — S-261', () => {
    const { limits, issues } = resolveLimits({ timeout: '720h' }, { ...CEILINGS, timeoutMs: null });

    expect(issues).toEqual([]);
    expect(limits.timeoutMs).toBe(720 * 3_600_000);
  });

  it('reads the limits it was given, a cost from the inputs included', () => {
    const { limits } = resolveLimits(
      {
        timeout: '12h',
        maxCostUsd: '{{ inputs.budget }}',
        concurrency: 'parallel',
        maxParallel: 2,
      },
      CEILINGS,
    );

    expect(limits).toMatchObject({
      timeoutMs: 43_200_000,
      maxCostUsd: '{{ inputs.budget }}',
      concurrency: 'parallel',
      maxParallel: 2,
    });
  });

  it('refuses maxParallel without parallel — S-253', () => {
    expect(keysOf(resolveLimits({ maxParallel: 2 }, CEILINGS).issues)).toEqual([
      'workflow.error.maxParallelWithoutParallel',
    ]);
    expect(
      keysOf(resolveLimits({ maxParallel: 11, concurrency: 'parallel' }, CEILINGS).issues),
    ).toEqual(['workflow.error.aboveCeiling']);
  });
});

describe('the definition a text says — plan 32, B-05', () => {
  const REVIEW = workflowText(
    `limits: { maxRunsPerHour: 10, timeout: 30m, concurrency: skip }
inputs:
  spec: { type: path, label: Spec, example: specs/001/, required: true }
  batches: { type: list, label: Lotes, default: [a, b], options: [a, b, c] }
notifyOn: [runFailed]
runs: { keep: 30d }
steps:
  review:
    action: session.start
    workspace: ~/projects/app
    permissions: rules-only
    prompt: Revise.
    timeout: 10m
    next:
      - when: { steps.review.output.verdict: { equals: approved } }
        goto: notify-ok
      - { fail: "reprovado" }
  notify-ok:
    action: notify
    message: ok
    onError: continue
    onExhausted: { goto: review }
    maxVisits: 2
    notes: só avisa
    remediations: [retry]
  wait-a-bit:
    action: wait
    for: 5m
    next: { fail: parou }
  last:
    action: notify
    message: fim`,
    'trigger:\n  on: session.turnCompleted\n  where: { workspace: ~/projects/app, lastMessage: { contains: fim } }',
  );

  it('keeps the steps in the order of the text, the first as the entry — S-07', () => {
    const { definition, issues } = definitionOf(REVIEW);

    expect(issues).toEqual([]);
    expect([...definition.steps.keys()]).toEqual(['review', 'notify-ok', 'wait-a-bit', 'last']);
    expect(definition.entry).toBe('review');
    expect(definition).toMatchObject({
      name: 'Test',
      description: null,
      engine: null,
      trigger: {
        on: 'session.turnCompleted',
        where: { workspace: `${HOME}/projects/app`, lastMessage: { contains: 'fim' } },
      },
      notifyOn: ['runFailed'],
      runs: { kind: 'days', days: 30 },
      limitsGiven: ['maxRunsPerHour', 'timeout', 'concurrency'],
    });
    expect(definition.inputs).toEqual([
      {
        name: 'spec',
        type: 'path',
        label: 'Spec',
        defaultValue: null,
        options: [],
        required: true,
        example: 'specs/001/',
      },
      {
        name: 'batches',
        type: 'list',
        label: 'Lotes',
        defaultValue: ['a', 'b'],
        options: ['a', 'b', 'c'],
        required: false,
        example: null,
      },
    ]);
  });

  it('resolves next: omitted, end, a failure and branches — S-09', () => {
    const { definition } = definitionOf(REVIEW);
    const steps = definition.steps;

    expect(steps.get('review')?.next).toEqual({
      kind: 'branches',
      branches: [
        {
          when: { 'steps.review.output.verdict': { equals: 'approved' } },
          target: { kind: 'step', step: 'notify-ok' },
        },
        { when: null, target: { kind: 'fail', reason: 'reprovado' } },
      ],
    });
    expect(steps.get('notify-ok')?.next).toEqual({
      kind: 'target',
      target: { kind: 'step', step: 'wait-a-bit' },
    });
    expect(steps.get('wait-a-bit')?.next).toEqual({
      kind: 'target',
      target: { kind: 'fail', reason: 'parou' },
    });
    expect(steps.get('last')?.next).toEqual({ kind: 'target', target: { kind: 'end' } });
    expect(steps.get('notify-ok')).toMatchObject({
      onError: 'continue',
      onExhausted: { kind: 'step', step: 'review' },
      maxVisits: 2,
      maxVisitsSaid: true,
      notes: 'só avisa',
      remediations: ['retry'],
    });
    expect(steps.get('review')).toMatchObject({
      timeoutMs: 600_000,
      onError: 'fail',
      maxVisits: 1,
      maxVisitsSaid: false,
      children: null,
    });
    expect(steps.get('review')?.fields).toEqual({
      workspace: `${HOME}/projects/app`,
      permissions: 'rules-only',
      prompt: 'Revise.',
    });
    expect(
      definitionOf(
        workflowText('steps:\n  a: { action: notify, message: m, next: end }'),
      ).definition.steps.get('a')?.next,
    ).toEqual({
      kind: 'target',
      target: { kind: 'end' },
    });
  });

  it('points at a duration that is not one — S-10', () => {
    const { issues } = definitionOf(
      workflowText(
        'steps:\n  a: { action: wait, for: 0s }\n  b: { action: notify, message: m, timeout: 999999h }',
      ),
    );

    expect(issues).toEqual([
      { path: ['steps', 'a', 'for'], messageKey: 'workflow.error.durationInvalid', params: {} },
      { path: ['steps', 'b', 'timeout'], messageKey: 'workflow.error.durationInvalid', params: {} },
    ]);
  });

  it("expands ~ to the backend's home, and refuses another user's — S-11", () => {
    const own = definitionOf(
      workflowText(
        'steps:\n  a: { action: session.start, workspace: "~", prompt: p, permissions: ask-human }\n  b: { action: session.start, workspace: "{{ trigger.x }}", prompt: p, permissions: ask-human }',
        'trigger: { on: files.changed, workspace: ~/app, debounce: 0s }',
      ),
    );
    expect(own.definition.steps.get('a')?.fields['workspace']).toBe(HOME);
    expect(own.definition.steps.get('b')?.fields['workspace']).toBe('{{ trigger.x }}');
    expect(own.definition.trigger.fields['workspace']).toBe(`${HOME}/app`);
    expect(keysOf(own.issues)).toEqual(['workflow.error.durationInvalid']);

    const other = definitionOf(
      workflowText(
        'steps:\n  a: { action: session.start, workspace: ~outro/x, prompt: p, permissions: ask-human }',
      ),
    );
    expect(other.issues).toEqual([
      { path: ['steps', 'a', 'workspace'], messageKey: 'workflow.error.pathInvalid', params: {} },
    ]);
  });

  it('refuses maxVisits above the ceiling — S-41', () => {
    expect(
      keysOf(
        definitionOf(workflowText('steps:\n  a: { action: notify, message: m, maxVisits: 11 }'))
          .issues,
      ),
    ).toEqual(['workflow.error.aboveCeiling']);
  });

  it('keeps the sub-flow of a foreach in its own order', () => {
    const { definition } = definitionOf(
      workflowText(
        'runs: { keep: 50 }\nsteps:\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      one: { action: notify, message: m }\n      two: { action: notify, message: n }',
      ),
    );

    expect([...(definition.steps.get('each')?.children?.keys() ?? [])]).toEqual(['one', 'two']);
    expect(definition.steps.get('each')?.children?.get('one')?.path).toEqual([
      'steps',
      'each',
      'steps',
      'one',
    ]);
    expect(definition.runs).toEqual({ kind: 'count', count: 50 });
  });
});

describe('what this installation runs — plan 32, D-07', () => {
  const catalogue: WorkflowCatalogue = {
    actions: new Map([
      ['notify', null],
      ['foreach', 34],
      ['email.send', 37],
    ]),
    triggers: new Map([
      ['manual', null],
      ['schedule', 37],
    ]),
    fields: new Map([
      ['autonomy', 34],
      ['limits.maxIterations', 34],
      ['output:handoff', 34],
    ]),
  };
  const here: WorkflowAvailability = {
    actions: new Set(['notify']),
    triggers: new Set(['manual']),
    plans: new Set([32]),
  };

  it('calls an action and a trigger the proposal does not know unknown — S-14, S-15', () => {
    const found = checkAvailability(
      rawOf(workflowText('steps:\n  a: { action: frobnicate }', 'trigger: { on: nope }')),
      catalogue,
      here,
    );

    expect(found.issues).toEqual([
      {
        path: ['trigger', 'on'],
        messageKey: 'workflow.error.unknownTrigger',
        params: { trigger: 'nope' },
      },
      {
        path: ['steps', 'a', 'action'],
        messageKey: 'workflow.error.unknownAction',
        params: { action: 'frobnicate' },
      },
    ]);
    expect(found.unknown).toEqual([['trigger'], ['steps', 'a']]);
  });

  it('calls one of a later plan unavailable, naming the plan — S-237', () => {
    const found = checkAvailability(
      rawOf(
        workflowText(
          'autonomy: balanced\nlimits: { maxIterations: 3, timeout: 5m }\nsteps:\n  mail: { action: email.send, subject: s, body: b }\n  each:\n    action: foreach\n    items: [a]\n    steps:\n      inner: { action: session.start, output: handoff }\n  plain: oops',
          'trigger: { on: schedule, cron: "0 9 * * *" }',
        ),
      ),
      catalogue,
      here,
    );

    expect(found.issues).toEqual([
      {
        path: ['autonomy'],
        messageKey: 'workflow.error.fieldUnavailable',
        params: { field: 'autonomy', plan: 34 },
      },
      {
        path: ['limits', 'maxIterations'],
        messageKey: 'workflow.error.fieldUnavailable',
        params: { field: 'limits.maxIterations', plan: 34 },
      },
      {
        path: ['trigger', 'on'],
        messageKey: 'workflow.error.triggerUnavailable',
        params: { trigger: 'schedule', plan: 37 },
      },
      {
        path: ['steps', 'mail', 'action'],
        messageKey: 'workflow.error.actionUnavailable',
        params: { action: 'email.send', plan: 37 },
      },
      {
        path: ['steps', 'each', 'action'],
        messageKey: 'workflow.error.actionUnavailable',
        params: { action: 'foreach', plan: 34 },
      },
      {
        path: ['steps', 'each', 'steps', 'inner', 'action'],
        messageKey: 'workflow.error.unknownAction',
        params: { action: 'session.start' },
      },
    ]);
  });

  it('finds the handoff of a session once its action is known, and says nothing of a text that has neither', () => {
    const known = {
      ...catalogue,
      actions: new Map([...catalogue.actions, ['session.start', null]]),
    };
    const handoff = checkAvailability(
      rawOf(workflowText('steps:\n  a: { action: session.start, output: handoff }')),
      known,
      { ...here, actions: new Set(['session.start']) },
    );
    expect(handoff.issues).toEqual([
      {
        path: ['steps', 'a', 'output'],
        messageKey: 'workflow.error.fieldUnavailable',
        params: { field: 'output', plan: 34 },
      },
    ]);
    expect(checkAvailability({ steps: 'x', trigger: 'y' }, catalogue, here).issues).toEqual([]);
    expect(
      checkAvailability({ steps: { a: { action: 3 } }, trigger: { on: 3 } }, catalogue, here)
        .issues,
    ).toEqual([]);
    expect(
      checkAvailability(rawOf(workflowText('autonomy: x\nsteps: {}')), catalogue, {
        ...here,
        plans: new Set([32, 34]),
      }).issues,
    ).toEqual([]);
  });
});
