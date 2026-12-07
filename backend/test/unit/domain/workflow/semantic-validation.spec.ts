import { describe, expect, it } from 'vitest';

import { FlowGraph, insideWorkspace, validateSemantics } from '@domain/workflow';
import type { InstallationSnapshot, WorkflowFindings } from '@domain/workflow';
import { definitionOf, keysOf, snapshot, workflowText } from '../../../support/workflow/workflows';

function validate(text: string, installation: InstallationSnapshot = snapshot()): WorkflowFindings {
  return validateSemantics(definitionOf(text).definition, installation);
}

function errorsOf(body: string, head?: string, installation?: InstallationSnapshot): string[] {
  return keysOf(validate(workflowText(body, head), installation).errors);
}

const SESSION = 'action: session.start, workspace: /w, prompt: p, permissions: ask-human';

describe('the flow — plan 32, B-09', () => {
  it('refuses a goto to a step that does not exist — S-29', () => {
    const found = validate(
      workflowText(
        'steps:\n  a:\n    action: notify\n    message: m\n    next: [{ goto: nope }]\n    onError: { goto: gone }',
      ),
    );

    expect(found.errors).toEqual([
      {
        path: ['steps', 'a', 'next'],
        messageKey: 'workflow.error.gotoUnknown',
        params: { step: 'nope' },
      },
      {
        path: ['steps', 'a', 'onError'],
        messageKey: 'workflow.error.gotoUnknown',
        params: { step: 'gone' },
      },
    ]);
  });

  it('refuses a step no path reaches — S-30', () => {
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: m, next: end }\n  b: { action: notify, message: n }',
      ),
    ).toEqual(['workflow.error.unreachable']);
  });

  it('refuses a loop without maxVisits, and accepts it with maxVisits: 3 — S-31', () => {
    const loop = (visits: string) =>
      `steps:\n  check: { action: notify, message: m${visits} }\n  fix:\n    action: notify\n    message: n\n    next: check`;

    expect(errorsOf(loop(''))).toEqual(['workflow.error.cycleWithoutMaxVisits']);
    expect(errorsOf(loop(', maxVisits: 3'))).toEqual([]);
    expect(errorsOf(loop(', maxVisits: 1'))).toEqual(['workflow.error.cycleWithoutMaxVisits']);
    expect(errorsOf('steps:\n  self: { action: notify, message: m, next: self }')).toEqual([
      'workflow.error.cycleWithoutMaxVisits',
    ]);
  });

  it('refuses a `next` whose otherwise is not the last — S-26', () => {
    expect(
      errorsOf(
        'steps:\n  a:\n    action: notify\n    message: m\n    next:\n      - goto: b\n      - when: { inputs.x: { equals: 1 } }\n        goto: end\n  b: { action: notify, message: n }',
      ),
    ).toEqual(['workflow.error.otherwiseNotLast']);
  });

  it('reads the order of a graph: before, reachable and the loops', () => {
    const { definition } = definitionOf(
      workflowText(
        'steps:\n  a: { action: notify, message: m }\n  b: { action: notify, message: n, maxVisits: 2, next: [{ when: { x: { equals: 1 } }, goto: a }, { goto: c }] }\n  c: { action: notify, message: o }',
      ),
    );
    const graph = new FlowGraph(definition.steps);

    expect([...graph.before('c')].sort()).toEqual(['a', 'b']);
    expect([...graph.before('a')].sort()).toEqual(['a', 'b']);
    expect([...graph.reachable()].sort()).toEqual(['a', 'b', 'c']);
    expect(graph.cycles()).toEqual([['a', 'b']]);
    expect(new FlowGraph(new Map()).reachable().size).toBe(0);
  });
});

describe('the templates — plan 32, B-07, B-09', () => {
  it('refuses reading a step that never runs before — S-32', () => {
    const found = validate(
      workflowText(
        'steps:\n  a: { action: notify, message: "{{ steps.b.output.x }}" }\n  b: { action: notify, message: m }',
      ),
    );

    expect(found.errors).toEqual([
      {
        path: ['steps', 'a', 'message'],
        messageKey: 'workflow.error.templateStepNotBefore',
        params: { step: 'b' },
      },
    ]);
  });

  it('lets a step read one before it, and its own output in its next — S-21', () => {
    expect(
      errorsOf(
        `steps:\n  a: { ${SESSION} }\n  b:\n    action: notify\n    message: "{{ steps.a.output.verdict }}"\n    next:\n      - when: { steps.b.output.delivered: { equals: true } }\n        goto: end\n      - { fail: x }`,
      ),
    ).toEqual([]);
  });

  it('refuses a step that does not exist, a root that does not, and a broken expression — S-20, S-21', () => {
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: "{{ steps.nope.output }} {{ secrets.x }} {{ inputs.a | shell }}" }',
      ),
    ).toEqual([
      'workflow.error.filterUnknown',
      'workflow.error.templateStepUnknown',
      'workflow.error.templatePathInvalid',
    ]);
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: "{{ steps.a.output", next: [{ when: { steps.x.output: { equals: 1 } }, goto: end }] }',
      ),
    ).toEqual(['workflow.error.templateStepUnknown', 'workflow.error.templateInvalid']);
  });

  it('reads item, iteration and the alias inside a foreach, and the steps before it', () => {
    expect(
      errorsOf(
        `steps:\n  first: { ${SESSION} }\n  each:\n    action: foreach\n    items: [a]\n    as: batch\n    steps:\n      do: { action: notify, message: "{{ batch }} {{ item.index }} {{ iteration }} {{ steps.first.output.x }}" }\n      after: { action: notify, message: "{{ steps.do.output.delivered }}" }`,
      ),
    ).toEqual([]);
    expect(errorsOf('steps:\n  a: { action: notify, message: "{{ item }}" }')).toEqual([
      'workflow.error.templatePathInvalid',
    ]);
  });

  it('refuses a notice that interpolates what the agent said — S-38', () => {
    const found = validate(
      workflowText(
        `steps:\n  a: { ${SESSION} }\n  b: { action: notify, message: "{{ steps.a.output.text }} {{ trigger.lastMessage }} {{ steps.a.output.verdict }}" }`,
        'trigger: { on: session.turnCompleted }',
      ),
    );

    expect(found.errors).toEqual([
      {
        path: ['steps', 'b', 'message'],
        messageKey: 'workflow.error.notifyContent',
        params: { path: 'steps.a.output.text' },
      },
      {
        path: ['steps', 'b', 'message'],
        messageKey: 'workflow.error.notifyContent',
        params: { path: 'trigger.lastMessage' },
      },
    ]);
  });
});

describe('the engines and their capabilities — plan 32, B-09', () => {
  it('warns, never refuses, a question or a plan trigger on an engine without it — S-33', () => {
    const questions = validate(
      workflowText(
        'engine: bare\nsteps:\n  a: { action: notify, message: m }',
        'trigger: { on: session.questionAsked }',
      ),
    );
    const plans = validate(
      workflowText(
        'engine: bare\nsteps:\n  a: { action: notify, message: m }',
        'trigger: { on: session.planProposed }',
      ),
    );

    expect(questions.errors).toEqual([]);
    expect(questions.warnings).toEqual([
      {
        path: ['trigger', 'on'],
        messageKey: 'workflow.warning.capabilityMissing',
        params: { engine: 'bare', capability: 'questions' },
      },
    ]);
    expect(keysOf(plans.warnings)).toEqual(['workflow.warning.capabilityMissing']);
    expect(
      validate(
        workflowText(
          'steps:\n  a: { action: notify, message: m }',
          'trigger: { on: session.questionAsked }',
        ),
      ).warnings,
    ).toEqual([]);
  });

  it('refuses an output schema on an engine without structuredOutput — S-34', () => {
    expect(
      errorsOf(
        `steps:\n  a: { ${SESSION}, engine: bare, output: { schema: { verdict: { enum: [ok] } } } }`,
      ),
    ).toEqual(['workflow.error.outputUnavailable']);
    expect(
      errorsOf(`steps:\n  a: { ${SESSION}, output: { schema: { verdict: { enum: [ok] } } } }`),
    ).toEqual([]);
  });

  it('refuses a cost ceiling on an engine that reports no cost — S-35', () => {
    expect(
      errorsOf(`limits: { maxCostUsd: 5 }\nsteps:\n  a: { ${SESSION}, engine: bare }`),
    ).toEqual(['workflow.error.costUnavailable']);
    expect(errorsOf(`steps:\n  a: { ${SESSION}, engine: bare }`)).toEqual([]);
    expect(errorsOf(`limits: { maxCostUsd: 5 }\nsteps:\n  a: { ${SESSION} }`)).toEqual([]);
  });

  it('refuses an engine the installation does not register, naming it — S-36', () => {
    const found = validate(
      workflowText(
        `engine: codex\nsteps:\n  a: { ${SESSION}, engine: gemini }`,
        'trigger: { on: session.planProposed }',
      ),
    );

    expect(found.errors).toEqual([
      {
        path: ['steps', 'a', 'engine'],
        messageKey: 'workflow.error.engineUnknown',
        params: { engine: 'gemini' },
      },
      { path: ['engine'], messageKey: 'workflow.error.engineUnknown', params: { engine: 'codex' } },
    ]);
  });
});

describe('the folders, the patterns and the trigger — plan 32, B-09', () => {
  it('refuses a folder the allowlist does not let the user open — S-37', () => {
    const installation = snapshot({ workspaces: new Map([['/w', false]]) });

    expect(errorsOf(`steps:\n  a: { ${SESSION} }`, undefined, installation)).toEqual([
      'workflow.error.workspaceNotAllowed',
    ]);
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: m }',
        'trigger: { on: files.changed, workspace: /w }',
        installation,
      ),
    ).toEqual(['workflow.error.workspaceNotAllowed']);
  });

  it('refuses a pattern RE2 does not take, and one too long — S-27, S-235', () => {
    const at = (pattern: string) =>
      errorsOf(
        `steps:\n  a:\n    action: notify\n    message: m\n    next: [{ when: { inputs.x: { matches: ${JSON.stringify(pattern)} } }, goto: end }]`,
      );

    expect(at('^fix(\\(.+\\))?:')).toEqual([]);
    expect(at('(a)\\1')).toEqual(['workflow.error.patternInvalid']);
    expect(at('a'.repeat(512))).toEqual([]);
    expect(at('a'.repeat(513))).toEqual(['workflow.error.patternTooLong']);
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: m }',
        'trigger:\n  on: session.started\n  where: { workspace: /w, session.origin: any, kind: shell, title: { matches: "(?=x)" } }',
      ),
    ).toEqual(['workflow.error.patternInvalid']);
  });

  it('lets a permission trigger only warn — S-80', () => {
    expect(
      errorsOf(
        `steps:\n  a: { ${SESSION} }\n  b: { action: notify, message: m }`,
        'trigger: { on: permission.requested }',
      ),
    ).toEqual(['workflow.error.actionNotForTrigger']);
  });

  it('checks a watched folder: globs inside it, a debounce between 1 s and 60 s — S-247', () => {
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: m }',
        'trigger: { on: files.changed, workspace: /w, paths: ["src/**", "/etc/*", "../x"], debounce: 90s }',
      ),
    ).toEqual([
      'workflow.error.outOfRange',
      'workflow.error.globInvalid',
      'workflow.error.globInvalid',
    ]);
    expect(
      errorsOf(
        'steps:\n  a: { action: notify, message: m }',
        'trigger: { on: files.changed, workspace: /w, debounce: 5s }',
      ),
    ).toEqual([]);
  });

  it('refuses a step name used twice, sub-flows included — S-234', () => {
    const found = validate(
      workflowText(
        'steps:\n  a: { action: notify, message: m }\n  each:\n    action: foreach\n    items: [x]\n    steps:\n      a: { action: notify, message: n }',
      ),
    );

    expect(found.errors).toEqual([
      {
        path: ['steps', 'a'],
        messageKey: 'workflow.error.stepNameDuplicate',
        params: { step: 'a' },
      },
      {
        path: ['steps', 'each', 'steps', 'a'],
        messageKey: 'workflow.error.stepNameDuplicate',
        params: { step: 'a' },
      },
    ]);
  });

  it('checks the condition of a repeat', () => {
    expect(
      errorsOf(
        'steps:\n  again:\n    action: repeat\n    until: { steps.nope.output.x: { equals: 1 } }\n    steps:\n      once: { action: notify, message: m }',
      ),
    ).toEqual(['workflow.error.templateStepUnknown']);
  });
});

describe('the list `allow` of `auto` — plan 32, D-23, S-241', () => {
  const start = (rest: string) =>
    `steps:\n  a: { action: session.start, workspace: /w, prompt: p, ${rest} }`;

  it('takes kinds with their scope, inside the folder', () => {
    expect(
      errorsOf(
        start(
          'permissions: auto, allow: [{ kind: file.edit, under: src/ }, { kind: shell, command: "pnpm test*" }, { kind: file.read, under: /w/docs }]',
        ),
      ),
    ).toEqual([]);
  });

  it('refuses allow without auto, and auto without allow', () => {
    expect(
      errorsOf(start('permissions: rules-only, allow: [{ kind: shell, command: x }]')),
    ).toEqual(['workflow.error.allowWithoutAuto']);
    expect(errorsOf(start('permissions: auto'))).toEqual(['workflow.error.autoWithoutAllow']);
  });

  it('refuses an unknown kind, a kind with no target, a missing or wrong scope, a path out of the folder', () => {
    expect(
      errorsOf(
        start(
          'permissions: auto, allow: [{ kind: teleport, under: x }, { kind: mcp, command: x }, { kind: file.edit }, { kind: shell, under: x }, { kind: file.write, under: ../outside }, { kind: file.read, under: /etc }]',
        ),
      ),
    ).toEqual([
      'workflow.error.allowKindUnknown',
      'workflow.error.allowKindWithoutTarget',
      'workflow.error.allowScopeMissing',
      'workflow.error.allowScopeMissing',
      'workflow.error.allowOutsideWorkspace',
      'workflow.error.allowOutsideWorkspace',
    ]);
  });

  it('knows what stays inside a folder', () => {
    expect(insideWorkspace('src/../lib', '/w')).toBe(true);
    expect(insideWorkspace('./src', '/w/')).toBe(true);
    expect(insideWorkspace('/w', '/w')).toBe(true);
    expect(insideWorkspace('../../x', '/w')).toBe(false);
    expect(insideWorkspace('/wx', '/w')).toBe(false);
    expect(insideWorkspace('src', '{{ trigger.session.workspace }}')).toBe(true);
    expect(insideWorkspace('src/../..', '{{ trigger.session.workspace }}')).toBe(false);
    expect(insideWorkspace('/abs', '{{ x }}')).toBe(false);
    expect(insideWorkspace('src', undefined)).toBe(true);
  });
});
