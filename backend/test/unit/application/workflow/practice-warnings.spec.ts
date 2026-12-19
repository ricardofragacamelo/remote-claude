import { describe, expect, it } from 'vitest';

import { practiceWarnings } from '@application/workflow';
import { unreachableFixOf } from '@application/workflow/practice-warnings';
import type { PracticeIssue } from '@application/workflow';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

function warnings(body: string, head?: string): readonly PracticeIssue[] {
  return practiceWarnings(definitionOf(workflowText(body, head)).definition);
}

function keys(found: readonly PracticeIssue[]): string[] {
  return found.map((issue) => `${String(issue.params['step'] ?? '')}:${issue.messageKey}`);
}

/** A session handled on failure, so only the rule under test speaks. */
function session(name: string, extra = ''): string {
  return `  ${name}:
    action: session.start
    workspace: /w
    permissions: ask-human
    prompt: p
    onError: continue
${extra}`;
}

describe('a session left open — plan 42, D-05', () => {
  it('warns with the correction when no step closes it — S-41', () => {
    const found = warnings(
      `steps:\n${session('work', '    closeAfter: false\n')}  tell: { action: notify, message: m }`,
    );

    expect(found).toEqual([
      {
        path: ['steps', 'work'],
        messageKey: 'workflow.warning.sessionNeverClosed',
        params: { step: 'work' },
        fix: {
          kind: 'insertStep',
          path: 'steps',
          field: 'close-work',
          value: 'action: session.close\nsession: "{{ steps.work.output.sessionId }}"\n',
        },
      },
    ]);
  });

  it('says nothing when every way closes it, or when it closes after its turn', () => {
    const closed = `steps:\n${session('work', '    closeAfter: false\n')}  done:
    action: session.close
    session: "{{ steps.work.output.sessionId }}"`;
    expect(warnings(closed)).toEqual([]);
    expect(warnings(`steps:\n${session('work')}`)).toEqual([]);
  });

  it('warns without a correction when one way of two closes it — the boundary', () => {
    const body = `steps:\n${session('work', '    closeAfter: false\n')}  decide:
    action: notify
    message: d
    next:
      - when: { inputs.flag: { equals: true } }
        goto: close
      - goto: end
  close:
    action: session.close
    session: work`;
    const found = warnings(body);

    expect(keys(found)).toEqual(['work:workflow.warning.sessionNeverClosed']);
    expect(found[0]?.fix).toBeUndefined();
  });

  it('names the correction apart from a step that has the name already', () => {
    const body = `steps:\n${session('work', '    closeAfter: false\n')}  close-work: { action: notify, message: m }`;

    expect(warnings(body)[0]?.fix?.field).toBe('close-work-2');
  });
});

describe('a failure nobody handles — plan 42, D-05', () => {
  it('warns of a session with neither onError nor remediations', () => {
    const body = `steps:
  work:
    action: session.start
    workspace: /w
    permissions: ask-human
    prompt: p`;

    expect(keys(warnings(body))).toEqual(['work:workflow.warning.failureUnhandled']);
    expect(warnings(body)[0]?.fix).toBeUndefined();
  });

  it('says nothing with remediations, with onError, or for a step that cannot fail', () => {
    const remedied = `steps:
  work:
    action: session.start
    workspace: /w
    permissions: ask-human
    prompt: p
    remediations: [retry]`;
    expect(warnings(remedied)).toEqual([]);
    expect(warnings(`steps:\n${session('work')}`)).toEqual([]);
    expect(warnings('steps:\n  tell: { action: notify, message: m }')).toEqual([]);
  });
});

describe('a loop with no ceiling — plan 42, D-05', () => {
  const LOOP = `steps:
  again:
    action: repeat
    until: { iteration: { greaterThan: 2 } }
    steps:
      work: { action: notify, message: w }`;

  it('warns of a repeat without maxIterations, the correction 10 — S-42', () => {
    expect(warnings(LOOP)).toEqual([
      {
        path: ['steps', 'again'],
        messageKey: 'workflow.warning.loopUnbounded',
        params: { step: 'again' },
        fix: { kind: 'addField', path: 'steps.again', field: 'maxIterations', value: '10' },
      },
    ]);
  });

  it('says nothing with maxIterations — S-42', () => {
    expect(warnings(LOOP.replace('    steps:', '    maxIterations: 4\n    steps:'))).toEqual([]);
  });
});

describe('a step nobody reaches — plan 42, D-20', () => {
  it('gives the error of always the correction of removing the step — S-43', () => {
    expect(
      unreachableFixOf({
        path: ['steps', 'each', 'steps', 'lost'],
        messageKey: 'workflow.error.unreachable',
        params: { step: 'lost' },
      }),
    ).toEqual({ kind: 'removeStep', path: 'steps.each.steps', field: 'lost', value: null });
  });

  it('corrects no other issue', () => {
    expect(
      unreachableFixOf({ path: ['steps', 'x'], messageKey: 'workflow.error.other', params: {} }),
    ).toBeNull();
    expect(
      unreachableFixOf({
        path: ['steps', 'x'],
        messageKey: 'workflow.error.unreachable',
        params: {},
      }),
    ).toBeNull();
  });
});

describe('the deliveries and the schedule — plan 42, D-17', () => {
  const HOOK = `steps:
  hook:
    action: webhook.call
    url: https://ci.example.com/x`;

  it('warns of a delivery nobody handles, and not with onError or its remediation — S-143', () => {
    expect(keys(warnings(HOOK))).toEqual(['hook:workflow.warning.deliveryUnhandled']);
    expect(warnings(`${HOOK}\n    onError: continue`)).toEqual([]);
    expect(warnings(`${HOOK}\n    remediations: [ignoreAndContinue]`)).toEqual([]);
    expect(keys(warnings(`${HOOK}\n    remediations: [stop]`))).toEqual([
      'hook:workflow.warning.deliveryUnhandled',
    ]);
  });

  it('warns of content that leaves by a webhook, and not without it — S-144', () => {
    const handled = `${HOOK}\n    onError: continue`;
    expect(keys(warnings(`${handled}\n    includeContent: true`))).toEqual([
      'hook:workflow.warning.contentLeaving',
    ]);
    expect(warnings(`${handled}\n    includeContent: false`)).toEqual([]);
  });

  it('warns of a schedule past once every 5 minutes, and not at it — S-145', () => {
    const tell = 'steps:\n  tell: { action: notify, message: m }';
    expect(warnings(tell, "trigger: { on: schedule, cron: '*/5 * * * *' }")).toEqual([]);
    expect(warnings(tell, "trigger: { on: schedule, cron: '*/4 * * * *' }")).toEqual([
      {
        path: ['trigger', 'cron'],
        messageKey: 'workflow.warning.scheduleFrequent',
        params: { perHour: 15 },
      },
    ]);
    expect(warnings(tell, "trigger: { on: schedule, cron: 'nonsense' }")).toEqual([]);
  });

  it('warns of a scheduled session with no ceiling of cost nor of time — S-146', () => {
    const body = `steps:\n${session('work')}`;
    const daily = "trigger: { on: schedule, cron: '0 9 * * *' }";

    expect(keys(warnings(body, daily))).toEqual([
      'work:workflow.warning.scheduledSessionUnbounded',
    ]);
    expect(warnings(body, `${daily}\nlimits: { maxCostUsd: 5 }`)).toEqual([]);
    expect(warnings(body, `${daily}\nlimits: { timeout: 1h }`)).toEqual([]);
    expect(warnings(body)).toEqual([]);
  });

  it('finds the session of a scheduled workflow inside a loop', () => {
    const body = `steps:
  each:
    action: foreach
    items: [a]
    steps:
${session('work').replaceAll('\n  ', '\n      ').replace(/^ {2}/, '      ')}`;

    expect(keys(warnings(body, "trigger: { on: schedule, cron: '0 9 * * *' }"))).toEqual([
      'work:workflow.warning.scheduledSessionUnbounded',
    ]);
  });
});
