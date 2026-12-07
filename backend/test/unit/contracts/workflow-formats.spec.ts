import { describe, expect, it } from 'vitest';
import YAML from 'yaml';

import { contractValidator, validatorOf } from '../../support/contracts/json-schemas';

/**
 * The two text formats of the workflow, as JSON Schema says them (plan 32, B-02): what a person
 * writes (`workflow@1`) and the record of a run (`run@1`).
 */

const ajv = contractValidator();
const workflow = validatorOf(ajv, 'formats/workflow.schema.json');
const run = validatorOf(ajv, 'formats/run.schema.json');

/** The example of §6.1 of the proposal, whole. */
const REVIEW = `
# Revisão automática: quando a sessão de implementação disser que terminou,
# uma segunda sessão revisa o diff antes de eu olhar.
format: remote-claude/workflow@1
name: Revisão automática depois de implementar

trigger:
  on: session.turnCompleted
  where:
    workspace: ~/projects/meu-app
    session.origin: human            # não reage a sessões abertas por workflow
    lastMessage: { contains: "implementação concluída" }

limits:
  maxRunsPerHour: 10
  timeout: 30m
  concurrency: skip

steps:
  review:
    action: session.start
    workspace: "{{ trigger.session.workspace }}"
    permissions: rules-only
    prompt: |
      Revise as mudanças da sessão "{{ trigger.session.title }}" com \`git diff\`.
    output:
      schema:
        verdict: { enum: [approved, changes-requested] }
        issues:  { type: list, of: text }
    closeAfter: true
    next:
      - when: { steps.review.output.verdict: { equals: approved } }
        goto: notify-ok
      - goto: send-back

  send-back:
    action: session.prompt
    session: "{{ trigger.session.id }}"
    prompt: |
      O revisor pediu mudanças:
      <<<
      {{ steps.review.output.issues | bullets }}
      >>>
    next: end

  notify-ok:
    action: notify
    severity: success
    message: "{{ trigger.session.title }} aprovada pelo revisor"
`;

/** The example of §13.2, with the head every text needs. */
const FIXED_ANSWER = `
format: remote-claude/workflow@1
name: Resposta fixa
trigger:
  on: session.questionAsked
  where:
    questions[*].header: { equals: "Pacotes" }
steps:
  answer:
    action: question.answer
    answers:
      Pacotes: pnpm
`;

/** One step of every action the proposal knows — the schema is born whole (D-07). */
const EVERY_ACTION = `
format: remote-claude/workflow@1
name: Todas as ações
trigger: { on: manual }
inputs:
  spec: { type: path, label: Spec }
autonomy: balanced
verify: pnpm test
git: { commit: perItem, worktree: false }
limits: { maxParallel: 2, concurrency: parallel, maxIterations: 5 }
steps:
  start:
    action: session.start
    workspace: ~/projects/app
    prompt: Faça.
    permissions: auto
    allow:
      - { kind: file.edit, under: src/ }
      - { kind: shell, command: "pnpm test*" }
  prompt: { action: session.prompt, session: "{{ steps.start.output.sessionId }}", prompt: Mais. }
  interrupt: { action: session.interrupt, session: "{{ steps.start.output.sessionId }}" }
  close: { action: session.close, session: "{{ steps.start.output.sessionId }}" }
  tell: { action: notify, message: Pronto, channels: [center, push] }
  ask:
    action: decision.request
    title: Qual?
    questions:
      - prompt: Qual caminho?
        options: [A, { label: B, needsText: true }]
        recommendation: { option: A, why: mais simples, confidence: high }
    deadline: 2h
    onDeadline: recommended
  pause: { action: wait, for: 5m }
  child: { action: workflow.run, workflow: Outro, inputs: { x: 1 } }
  check-first: { action: preflight, checks: [workspaceClean, branch] }
  each:
    action: foreach
    items: [a, b]
    as: batch
    steps:
      inner: { action: verify, command: pnpm test }
  again:
    action: repeat
    until: { steps.inner.output.passed: { equals: true } }
    steps:
      once: { action: diagnose }
  answer: { action: question.answer, from: "{{ steps.start.output.structured }}" }
  plan: { action: plan.decide, decision: approve, reason: ok }
  mail: { action: email.send, subject: Fim, body: "{{ run.id }}" }
  hook: { action: webhook.call, url: "https://example.test/hook", method: POST }
`;

function errorsOf(text: string): readonly { instancePath: string; keyword: string }[] {
  const valid = workflow(YAML.parse(text));
  return valid ? [] : (workflow.errors ?? []);
}

describe('the format of a workflow — plan 32, S-02', () => {
  it('accepts the example of §6.1, whole', () => {
    expect(errorsOf(REVIEW)).toEqual([]);
  });

  it('accepts the example of §13.2', () => {
    expect(errorsOf(FIXED_ANSWER)).toEqual([]);
  });

  it('knows every action and trigger of the proposal, the ones of plans 34, 35 and 37 included — D-07', () => {
    expect(errorsOf(EVERY_ACTION)).toEqual([]);
    expect(
      errorsOf(
        'format: remote-claude/workflow@1\nname: x\ntrigger: { on: schedule, cron: "0 9 * * 1-5" }\nsteps: { a: { action: notify, message: m } }',
      ),
    ).toEqual([]);
    expect(
      errorsOf(
        'format: remote-claude/workflow@1\nname: x\ntrigger: { on: files.changed, workspace: ~/app, paths: ["src/**"], debounce: 5s }\nsteps: { a: { action: notify, message: m } }',
      ),
    ).toEqual([]);
  });

  it('refuses a text without format, with no step, or with a step without an action', () => {
    const base = YAML.parse(REVIEW) as Record<string, unknown>;

    const withoutFormat = { ...base };
    delete withoutFormat['format'];
    expect(workflow(withoutFormat)).toBe(false);

    expect(workflow({ ...base, steps: {} })).toBe(false);
    expect(workflow({ ...base, steps: { lonely: { message: 'x' } } })).toBe(false);
  });

  it('refuses a field the step does not have, and points at the step', () => {
    const base = YAML.parse(REVIEW) as Record<string, unknown>;

    expect(
      workflow({ ...base, steps: { tell: { action: 'notify', message: 'm', loud: true } } }),
    ).toBe(false);
    expect(workflow.errors?.[0]).toMatchObject({
      instancePath: '/steps/tell',
      keyword: 'unevaluatedProperties',
    });
  });

  it('takes the five permission profiles, `plan` not among them — D-08', () => {
    for (const permissions of ['ask-human', 'rules-then-human', 'rules-only', 'read-only']) {
      expect(
        errorsOf(REVIEW.replace('permissions: rules-only', `permissions: ${permissions}`)),
      ).toEqual([]);
    }
    expect(errorsOf(REVIEW.replace('permissions: rules-only', 'permissions: plan'))).not.toEqual(
      [],
    );
  });
});

/** A step of the timeline, in [status]. */
function stepIn(status: string, seq: number): Record<string, unknown> {
  return {
    seq,
    step: `s${String(seq)}`,
    action: 'notify',
    item: null,
    visit: 1,
    attempt: 1,
    status,
    startedAt: '2026-12-06T10:00:00.000Z',
    finishedAt: null,
    durationMs: null,
    cost: null,
    session: null,
    prompt: null,
    output: null,
    error:
      status === 'failed'
        ? {
            kind: 'sessionFailed',
            messageKey: 'workflow.runError.sessionFailed',
            params: {},
            details: null,
            log: null,
            diagnosis: null,
            remediations: ['retry', 'stop'],
            open: true,
          }
        : null,
    guidance: null,
    waitingFor: status === 'waiting' ? 'decision' : null,
  };
}

function record(status: string): Record<string, unknown> {
  return {
    format: 'remote-claude/run@1',
    id: 'run_1',
    workflow: { id: 'w1', name: 'Revisão', version: 2, hash: 'sha256:abc' },
    trigger: {
      on: 'manual',
      by: 'user-1',
      from: 'web',
      at: '2026-12-06T10:00:00.000Z',
      eventId: null,
      data: {},
    },
    inputs: {},
    status,
    position: null,
    startedAt: '2026-12-06T10:00:00.000Z',
    finishedAt: null,
    durationMs: null,
    cost: { amount: '0.42', unit: 'usd', budget: '2.00' },
    sessions: 1,
    depth: 0,
    parentRunId: null,
    limits: {
      maxDepth: 3,
      maxRunsPerHour: 10,
      timeoutMs: 1_800_000,
      maxCostUsd: '2.00',
      maxSessions: 10,
      concurrency: 'skip',
      maxParallel: 3,
      maxVisits: 1,
    },
    summary: null,
    counts: { steps: 7, decisions: 0, remediations: 0, errors: 1 },
    steps: ['pending', 'running', 'waiting', 'succeeded', 'failed', 'skipped', 'cancelled'].map(
      (state, index) => stepIn(state, index + 1),
    ),
    decisions: [],
    remediations: [],
    origin: 'native',
  };
}

describe('the format of a run — plan 32, S-03', () => {
  it('accepts a record with a step in each state', () => {
    expect(run(record('running'))).toBe(true);
  });

  it('accepts every state of a run, and refuses one outside the list of §8.3', () => {
    for (const status of [
      'queued',
      'running',
      'waiting',
      'paused',
      'succeeded',
      'failed',
      'stopped',
      'interrupted',
    ]) {
      expect(run(record(status))).toBe(true);
    }
    expect(run(record('done'))).toBe(false);
  });

  it('is the answer of GET /workflow-runs/:id', () => {
    expect(validatorOf(ajv, 'http/workflow-run.schema.json')(record('succeeded'))).toBe(true);
  });
});
