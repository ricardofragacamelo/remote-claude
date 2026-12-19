import { describe, expect, it } from 'vitest';

import {
  conditionSummary,
  dryRun,
  scalarOf,
  WorkflowDryRunStepLimitError,
  WorkflowDryRunUnknownStepError,
} from '@domain/workflow';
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

function ways(result: DryRunResult): string[] {
  return result.path.map((step) => step.step);
}

/** Three steps in a row, the second with an output that has an example. */
const CHAIN = `steps:
  first: { action: notify, message: 'one' }
  second:
    action: notify
    message: 'two'
    output:
      schema:
        count: { type: number, example: 3 }
  third: { action: notify, message: 'has {{ steps.second.output.count }}' }
  fourth: { action: notify, message: 'four' }`;

/** A check whose failure goes somewhere, or is retried, or fails the run. */
function failing(handling: string): string {
  return `steps:
  check:
    action: wait
    for: 1s
${handling}
  done: { action: notify, message: done, next: end }
  fixed: { action: notify, message: fixed, next: end }`;
}

describe('a dry-run from a step — plan 42, B-03', () => {
  it('is the dry-run of always without from nor failures — S-03', () => {
    const result = run(CHAIN);

    expect(ways(result)).toEqual(['first', 'second', 'third', 'fourth']);
    expect(result.path.every((step) => !step.simulated && step.remediation === null)).toBe(true);
  });

  it('begins at the third step with the outputs before it from their examples — S-09', () => {
    const result = run(CHAIN, { from: 'third' });

    expect(ways(result)).toEqual(['third', 'fourth']);
    expect(result.path[0]?.prompt).toBe('has 3');
    expect(result.path[0]?.errors).toEqual([]);
  });

  it('begins at the first step as if from were not given — S-10', () => {
    expect(run(CHAIN, { from: 'first' })).toEqual(run(CHAIN));
  });

  it('goes into a foreach at its first batch, the item from its example — S-11', () => {
    const body = `steps:
  before: { action: notify, message: 'b' }
  each:
    action: foreach
    items: '{{ inputs.files }}'
    steps:
      read: { action: notify, message: 'r {{ item.number }}' }
      write: { action: notify, message: 'w {{ item.number }}' }
  after: { action: notify, message: 'a' }`;
    const head = `trigger: { on: manual }
inputs:
  files: { type: list, label: Files }`;

    const listed = run(body, { from: 'write', inputs: { files: ['x', 'y'] } }, head);
    expect(listed.path.map((step) => [step.step, step.item])).toEqual([
      ['each', null],
      ['write', 0],
      ['read', 1],
      ['write', 1],
      ['after', null],
    ]);

    const empty = run(body, { from: 'write', inputs: { files: [] } }, head);
    expect(empty.path.map((step) => [step.step, step.item])).toEqual([
      ['each', null],
      ['write', 0],
      ['after', null],
    ]);
  });

  const ASKS = `steps:
  check:
    action: notify
    message: c
    output:
      schema:
        passed: { type: boolean }
  decide:
    action: notify
    message: d
    next:
      - when: { steps.check.output.passed: { equals: true } }
        goto: ok
      - goto: ko
  ok: { action: notify, message: ok, next: end }
  ko: { action: notify, message: ko, next: end }`;

  it('stops at the question of a value no example gives, naming the reference — S-12', () => {
    const result = run(ASKS, { from: 'decide' });

    expect(result.status).toBe('pending');
    expect(result.pending).toMatchObject({
      kind: 'branch',
      key: 'decide/-/1',
      step: 'decide',
      missing: ['steps.check.output.passed'],
    });
  });

  it('goes on with the value given for the reference, read as YAML — S-13', () => {
    const passed = run(ASKS, {
      from: 'decide',
      values: new Map([['steps.check.output.passed', scalarOf('true')]]),
    });
    expect(ways(passed)).toEqual(['decide', 'ok']);
    expect(passed.path[0]?.decidedBy).toBe('condition');

    const failed = run(ASKS, {
      from: 'decide',
      values: new Map([['steps.check.output.passed', scalarOf('false')]]),
    });
    expect(ways(failed)).toEqual(['decide', 'ko']);
  });

  it('refuses to begin at a step the text does not have, naming it — S-14', () => {
    expect(() => run(CHAIN, { from: 'nowhere' })).toThrow(WorkflowDryRunUnknownStepError);
    expect(() => run(CHAIN, { from: 'nowhere' })).toThrow(
      expect.objectContaining({ params: { step: 'nowhere' } }),
    );
  });
});

describe('a dry-run with failures — plan 42, B-03', () => {
  it('follows onError when the step that fails has it — S-15', () => {
    const result = run(failing('    onError: { goto: fixed }'), { failures: new Set(['check']) });

    expect(ways(result)).toEqual(['check', 'fixed']);
    expect(result.path[0]).toMatchObject({ simulated: true, next: 'fixed', decidedBy: 'flow' });
    expect(result.end).toBe('end');
  });

  it('goes on by its next with onError continue, the step marked failed', () => {
    const result = run(failing('    onError: continue\n    next: done'), {
      failures: new Set(['check']),
    });

    expect(ways(result)).toEqual(['check', 'done']);
    expect(result.path[0]?.simulated).toBe(true);
  });

  it('tries the remediation again and, used up, goes by onExhausted — S-16', () => {
    const result = run(
      failing('    remediations: [retry]\n    maxVisits: 3\n    onExhausted: { goto: fixed }'),
      { failures: new Set(['check']) },
    );

    expect(ways(result)).toEqual(['check', 'check', 'check', 'fixed']);
    expect(result.path.map((step) => step.visit)).toEqual([1, 2, 3, 1]);
    expect(result.end).toBe('end');
  });

  it('ends the way in failure when nothing handles the failure — S-17', () => {
    const result = run(failing(''), { failures: new Set(['check']) });

    expect(ways(result)).toEqual(['check']);
    expect(result.end).toBe('fail');
    expect(result.reason).toBe('check');
    expect(result.edges).toEqual(['check>$fail']);
  });

  it('marks simulated only the steps the test failed — S-18', () => {
    const result = run(failing('    onError: { goto: fixed }'), { failures: new Set(['check']) });

    expect(result.path.map((step) => [step.step, step.simulated])).toEqual([
      ['check', true],
      ['fixed', false],
    ]);
  });

  it('fails every batch of a step inside a loop — S-19', () => {
    const body = `steps:
  each:
    action: foreach
    items: [a, b, c]
    steps:
      work:
        action: wait
        for: 1s
        onError: continue`;
    const result = run(body, { failures: new Set(['work']) });

    expect(result.path.filter((step) => step.step === 'work').map((s) => s.simulated)).toEqual([
      true,
      true,
      true,
    ]);
  });

  it('refuses a failure of a step the text does not have — S-20', () => {
    expect(() => run(CHAIN, { failures: new Set(['first', 'ghost']) })).toThrow(
      expect.objectContaining({ code: 'WORKFLOW_DRY_RUN_UNKNOWN_STEP', params: { step: 'ghost' } }),
    );
  });

  it('stops at the ceiling of steps when a simulated failure loops back to itself — S-21', () => {
    expect(() =>
      run(failing('    onError: { goto: check }\n    maxVisits: 5000'), {
        failures: new Set(['check']),
      }),
    ).toThrow(WorkflowDryRunStepLimitError);
  });

  it('reads the state of the step that failed as failed — onError continue', () => {
    const body = `steps:
  check:
    action: wait
    for: 1s
    onError: continue
  report:
    action: notify
    message: 'was {{ steps.check.status }}'`;
    const result = run(body, { failures: new Set(['check']) });

    expect(result.path[1]?.prompt).toBe('was failed');
  });
});

describe('a delivery that fails in a dry-run — plan 42, D-17', () => {
  const DELIVERY = `steps:
  hook:
    action: webhook.call
    url: https://ci.example.com/hooks/x
    next: after
  after: { action: notify, message: 'got {{ steps.hook.status }}' }`;

  it('stops to ask the remediation, retry or ignore and continue — S-141', () => {
    const result = run(DELIVERY, { failures: new Set(['hook']) });

    expect(result.status).toBe('pending');
    expect(result.pending).toEqual({
      kind: 'remediation',
      key: 'hook/-/1/remediation',
      step: 'hook',
      options: [
        { branch: 0, to: 'after', condition: null, remediation: 'retry' },
        { branch: 1, to: 'after', condition: null, remediation: 'ignoreAndContinue' },
      ],
      missing: [],
    });
    expect(result.path[0]?.simulated).toBe(true);
  });

  it('goes on as a success with retry, and skips the step with ignore and continue — S-141', () => {
    const retried = run(DELIVERY, {
      failures: new Set(['hook']),
      choices: new Map([['hook/-/1/remediation', 0]]),
    });
    expect(ways(retried)).toEqual(['hook', 'after']);
    expect(retried.path[0]?.remediation).toBe('retry');
    expect(retried.path[1]?.prompt).toBe('got succeeded');

    const ignored = run(DELIVERY, {
      failures: new Set(['hook']),
      choices: new Map([['hook/-/1/remediation', 1]]),
    });
    expect(ignored.path[0]?.remediation).toBe('ignoreAndContinue');
    expect(ignored.path[1]?.prompt).toBe('got skipped');
  });

  it('takes retry with "always the first", and onError before asking', () => {
    expect(run(DELIVERY, { failures: new Set(['hook']), firstBranch: true }).status).toBe(
      'finished',
    );
    const handled = run(DELIVERY.replace('    next: after', '    onError: { goto: after }'), {
      failures: new Set(['hook']),
    });
    expect(handled.status).toBe('finished');
    expect(handled.path[0]?.remediation).toBeNull();
  });

  it('names the branch of a delivery with branches as where it goes', () => {
    const body = `steps:
  hook:
    action: email.send
    to: me
    subject: s
    body: b
    next:
      - when: { inputs.flag: { equals: true } }
        goto: yes
      - goto: no
  yes: { action: notify, message: y, next: end }
  no: { action: notify, message: n, next: end }`;
    const result = run(body, { failures: new Set(['hook']) });

    expect(result.pending?.options.map((option) => option.to)).toEqual(['yes', 'yes']);
  });
});

describe('a value typed for a reference — plan 42, D-02', () => {
  it('reads it as the YAML of a workflow would', () => {
    expect(scalarOf('true')).toBe(true);
    expect(scalarOf(' false ')).toBe(false);
    expect(scalarOf('null')).toBeNull();
    expect(scalarOf('~')).toBeNull();
    expect(scalarOf('42')).toBe(42);
    expect(scalarOf('-1.5')).toBe(-1.5);
    expect(scalarOf('"quoted"')).toBe('quoted');
    expect(scalarOf("'single'")).toBe('single');
    expect(scalarOf('plain text')).toBe('plain text');
  });
});
