import { describe, expect, it } from 'vitest';

import { conditionSummary, dryRun, WorkflowDryRunStepLimitError } from '@domain/workflow';
import type { DryRunRequest, DryRunResult } from '@domain/workflow';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

function request(overrides: Partial<DryRunRequest> = {}): DryRunRequest {
  return {
    inputs: {},
    choices: new Map(),
    values: new Map(),
    from: null,
    failures: new Set(),
    firstBranch: false,
    stepLimit: 200,
    matcher: new Re2PatternMatcher(),
    summary: conditionSummary,
    ...overrides,
  };
}

function run(body: string, overrides: Partial<DryRunRequest> = {}, head?: string): DryRunResult {
  return dryRun(definitionOf(workflowText(body, head)).definition, request(overrides));
}

const SESSION = 'workspace: /w, permissions: ask-human';

/** The example of §9.8: a spec in batches, each implemented in a session of its own. */
const BATCHES = `steps:
  each:
    action: foreach
    items: '{{ inputs.batches }}'
    as: batch
    steps:
      implement:
        action: session.start
        ${SESSION.replace(', ', '\n        ')}
        prompt: 'Implement {{ batch }} of {{ inputs.spec }}.'
  done: { action: notify, message: 'All of {{ inputs.spec }} done.' }`;

describe('a dry-run — plan 36, B-20', () => {
  it('goes batch by batch with the prompts interpolated — S-96', () => {
    const result = run(BATCHES, {
      inputs: { spec: 'spec.md', batches: ['models', 'routes', 'screens'] },
    });

    expect(result.status).toBe('finished');
    expect(result.end).toBe('end');
    expect(result.batches).toEqual([{ loop: 'each', labels: ['models', 'routes', 'screens'] }]);
    expect(result.path.map((step) => [step.step, step.item, step.prompt])).toEqual([
      ['each', null, null],
      ['implement', 0, 'Implement models of spec.md.'],
      ['implement', 1, 'Implement routes of spec.md.'],
      ['implement', 2, 'Implement screens of spec.md.'],
      ['done', null, 'All of spec.md done.'],
    ]);
    expect(result.path[1]).toMatchObject({
      loop: 'each',
      label: 'models',
      visit: 1,
    });
    expect(result.edges).toEqual([
      'each>implement',
      'implement>implement',
      'implement>done',
      'done>$end',
    ]);
  });

  it('follows the branch the example of an output decides — S-99', () => {
    const body = `steps:
  review:
    action: session.start
    ${SESSION.replace(', ', '\n    ')}
    prompt: p
    output:
      schema:
        verdict: { enum: [approved, changes], example: approved }
    next:
      - when: { steps.review.output.verdict: { equals: approved } }
        goto: ok
      - goto: back
  ok: { action: notify, message: ok, next: end }
  back: { action: notify, message: back }`;
    const result = run(body);

    expect(result.path.map((step) => step.step)).toEqual(['review', 'ok']);
    expect(result.path[0]).toMatchObject({ next: 'ok', decidedBy: 'example' });
  });

  it('stops at a condition on an output nobody produced, goes on with the choice, or always the first — S-100', () => {
    const body = `steps:
  review:
    action: session.start
    ${SESSION.replace(', ', '\n    ')}
    prompt: p
    next:
      - when: { steps.review.output.verdict: { equals: approved } }
        goto: ok
      - goto: back
  ok: { action: notify, message: ok, next: end }
  back: { action: notify, message: back }`;
    const stopped = run(body);

    expect(stopped.status).toBe('pending');
    expect(stopped.end).toBeNull();
    expect(stopped.pending).toEqual({
      kind: 'branch',
      key: 'review/-/1',
      step: 'review',
      options: [
        {
          branch: 0,
          to: 'ok',
          condition: 'steps.review.output.verdict = approved',
          remediation: null,
        },
        { branch: 1, to: 'back', condition: null, remediation: null },
      ],
      missing: ['steps.review.output.verdict'],
    });

    const chosen = run(body, { choices: new Map([['review/-/1', 1]]) });
    expect(chosen.path.map((step) => step.step)).toEqual(['review', 'back']);
    expect(chosen.path[0]?.decidedBy).toBe('choice');

    const first = run(body, { firstBranch: true });
    expect(first.path.map((step) => step.step)).toEqual(['review', 'ok']);
    expect(first.path[0]?.decidedBy).toBe('first');
  });

  it('marks a template path that leads nowhere as an error of the step, and goes on — S-101', () => {
    const result = run(`steps:
  tell: { action: notify, message: 'Hi {{ inputs.nobody }}' }
  after: { action: notify, message: done }`);

    expect(result.path[0]?.errors).toEqual([
      {
        messageKey: 'workflow.dryRun.pathMissing',
        params: { path: 'inputs.nobody' },
      },
    ]);
    expect(result.path[0]?.prompt).toBe('Hi {{ inputs.nobody }}');
    expect(result.path.map((step) => step.step)).toEqual(['tell', 'after']);
  });

  it('turns a loop at most maxVisits times, then takes onExhausted — S-102', () => {
    const result = run(`steps:
  check:
    action: notify
    message: m
    maxVisits: 3
    onExhausted: { goto: giveup }
  fix: { action: notify, message: f, next: check, maxVisits: 3 }
  giveup: { action: notify, message: g, next: { fail: tired } }`);

    expect(result.path.map((step) => step.step)).toEqual([
      'check',
      'fix',
      'check',
      'fix',
      'check',
      'fix',
      'giveup',
    ]);
    expect(result.end).toBe('fail');
    expect(result.reason).toBe('tired');
  });

  it('stops a loop with no way out at the ceiling of steps — S-103', () => {
    expect(() =>
      run(
        `steps:
  a: { action: notify, message: m, maxVisits: 100000, next: b }
  b: { action: notify, message: m, maxVisits: 100000, next: a }`,
        { stepLimit: 20 },
      ),
    ).toThrow(WorkflowDryRunStepLimitError);
  });

  it('gives the same result twice for the same request — S-106', () => {
    const inputs = { spec: 's', batches: ['a', 'b'] };
    expect(run(BATCHES, { inputs })).toEqual(run(BATCHES, { inputs }));
  });

  it('runs a repeat once a turn, a failure, a fallback that goes on, and an empty container', () => {
    const result = run(
      `steps:
  again:
    action: repeat
    until: { steps.work.output.ok: { equals: true } }
    steps:
      work: { action: notify, message: 'turn {{ iteration }}' }
  empty:
    action: foreach
    items: '{{ inputs.none }}'
    steps:
      inner: { action: notify, message: m }
  risky:
    action: notify
    message: r
    maxVisits: 1
    onExhausted: continue
  end-it: { action: notify, message: e, next: { fail: 'stop {{ inputs.x }}' } }`,
      { inputs: { x: 1 } },
    );

    expect(result.path.map((step) => [step.step, step.prompt])).toEqual([
      ['again', null],
      ['work', 'turn 1'],
      ['empty', null],
      ['risky', 'r'],
      ['end-it', 'e'],
    ]);
    expect(result.end).toBe('fail');
  });

  it('takes the otherwise when the conditions read false, and ends when none holds and none is left', () => {
    const body = `steps:
  pick:
    action: notify
    message: m
    next:
      - when: { inputs.flag: { equals: true } }
        goto: yes
      - goto: no
  yes: { action: notify, message: y, next: end }
  no: { action: notify, message: n }`;
    const otherwise = run(body, { inputs: { flag: false } });
    expect(otherwise.path.map((step) => [step.step, step.decidedBy])).toEqual([
      ['pick', 'condition'],
      ['no', 'flow'],
    ]);
    const held = run(body, { inputs: { flag: true } });
    expect(held.path[0]).toMatchObject({ next: 'yes', decidedBy: 'condition' });

    const none = run(
      `steps:
  pick:
    action: notify
    message: m
    next:
      - when: { inputs.flag: { equals: true } }
        goto: yes
  yes: { action: notify, message: y }`,
      { inputs: { flag: false } },
    );
    expect(none.path.map((step) => step.step)).toEqual(['pick']);
    expect(none.end).toBe('end');
  });

  it('ends at a goto to no step, fails a step out of visits by default, and goes on past one that continues', () => {
    expect(run('steps:\n  a: { action: notify, message: m, next: nope }').end).toBe('end');
    const tired = run(`steps:
  a: { action: notify, message: m, next: b }
  b: { action: notify, message: m, next: a }`);
    expect(tired.end).toBe('fail');
    expect(tired.reason).toBe('a');
    const on = run(
      `steps:
  a:
    action: notify
    message: m
    next:
      - when: { inputs.x: { equals: 1 } }
        goto: a
      - goto: b
    onExhausted: continue
  b: { action: notify, message: m }`,
      { inputs: { x: 1 } },
    );
    expect(on.path.map((step) => step.step)).toEqual(['a']);
    expect(on.end).toBe('end');
  });

  it('stops inside a batch for a choice, and names the batches written as objects', () => {
    const result = run(`steps:
  each:
    action: foreach
    items: [{ name: models }, { title: routes }, 7]
    steps:
      review:
        action: session.start
        ${SESSION.replace(', ', '\n        ')}
        prompt: p
        next:
          - when: { steps.review.output.ok: { equals: true } }
            goto: end
          - goto: review`);

    expect(result.batches).toEqual([{ loop: 'each', labels: ['models', 'routes', '7'] }]);
    expect(result.status).toBe('pending');
    expect(result.pending?.key).toBe('review/0/1');
  });

  it('reads no batch from a template that gives no list', () => {
    const result = run(
      `steps:
  each:
    action: foreach
    items: '{{ inputs.text }}'
    steps:
      a: { action: notify, message: m }`,
      { inputs: { text: 'not a list' } },
    );
    expect(result.batches).toEqual([{ loop: 'each', labels: [] }]);
  });
});
