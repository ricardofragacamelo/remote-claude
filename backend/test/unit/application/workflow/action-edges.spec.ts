import { describe, expect, it } from 'vitest';

import {
  DecisionRequestAction,
  entrySession,
  MissingFieldError,
  NotifyAction,
  recordField,
  requiredRaw,
  requiredText,
  runSession,
  SessionControlAction,
  SessionPromptAction,
  SessionStartAction,
  WorkflowRunAction,
} from '@application/workflow';
import type {
  ActionContext,
  StoredRun,
  TriggerIndex,
  WorkflowAdmission,
  WorkflowRunRepository,
} from '@application/workflow';
import type { WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  aRun,
  aStep,
} from '../../../support/builders/workflow.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import {
  FakeDesk,
  FakeNotifier,
  FakeWorkflowSessions,
} from '../../../support/workflow/actions-harness';

function run(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    ...aRun('wf-1', 'v-1', { id: 'run-1' }),
    origin: 'native',
    status: 'running',
    position: null,
    costAmount: '0',
    sessions: 0,
    summary: null,
    startedAt: WORKFLOW_NOW,
    finishedAt: null,
    rowVersion: 1,
    steps: [],
    items: [],
    remediations: [],
    decisions: [],
    wait: null,
    ...overrides,
  };
}

function step(
  fields: Record<string, unknown>,
  name = 'work',
  action = 'session.start',
): WorkflowStep {
  return {
    name,
    action,
    fields,
    next: { kind: 'target', target: { kind: 'end' } },
    timeoutMs: null,
    maxVisits: 1,
    maxVisitsSaid: false,
    onError: 'fail',
    onExhausted: 'fail',
    notes: null,
    remediations: null,
    children: null,
    path: ['steps', name],
  };
}

function context(
  fields: Record<string, unknown>,
  overrides: Partial<ActionContext> = {},
  steps: WorkflowStep[] = [],
): ActionContext {
  const own = step(fields);
  return {
    run: run(),
    definition: {
      engine: null,
      steps: new Map([own, ...steps].map((entry) => [entry.name, entry])),
    } as unknown as WorkflowDefinition,
    step: own,
    seq: 1,
    attempt: 1,
    scope: { run: { id: 'run-1' } },
    resume: null,
    claimSession: () => Promise.resolve(),
    ...overrides,
  };
}

describe('the fields of a step — plan 32, B-26', () => {
  it('requires what the format requires, and reads records and sessions with care', () => {
    expect(() => requiredText(context({}), 'prompt')).toThrow(MissingFieldError);
    expect(() => requiredRaw(step({}), 'title')).toThrow(/has no title/);
    expect(requiredText(context({ prompt: 'de {{ run.id }}' }), 'prompt')).toBe('de run-1');
    expect(recordField(step({ inputs: ['a'] }), 'inputs')).toBeNull();
    expect(recordField(step({ inputs: 'x' }), 'inputs')).toBeNull();
    expect(entrySession(context({}))).toBeNull();

    expect(runSession(run({ trigger: { on: 'manual', data: 'odd' } }), 's1')).toBeNull();
    expect(runSession(run({ trigger: { on: 'manual' } }), 's1')).toBeNull();
    expect(
      runSession(run({ trigger: { on: 'x', data: { session: { id: 3 } } } }), 's1'),
    ).toBeNull();
    expect(
      runSession(
        run({ trigger: { on: 'x', data: { session: { id: 's1', conversation: 'c' } } } }),
        's1',
      ),
    ).toEqual({ id: 's1', conversation: null, title: null, workspace: null });
    expect(
      runSession(
        run({ trigger: { on: 'x', data: { session: { id: 's1', workspace: '/srv/app' } } } }),
        's1',
      ),
    ).toMatchObject({ id: 's1', workspace: '/srv/app' });
    expect(
      runSession(run({ trigger: { on: 'x', data: { session: { id: 's2' } } } }), 's1'),
    ).toBeNull();
  });
});

describe('the session actions at their edges — plan 32, B-26', () => {
  it('reads an allow item without a scope, a handoff as its fixed schema (plan 34), and an output that is no schema', async () => {
    const sessions = new FakeWorkflowSessions();
    await new SessionStartAction(sessions).start(
      context({
        workspace: '/w',
        prompt: 'p',
        permissions: 'auto',
        allow: [{ kind: 'shell' }],
        output: 'handoff',
        waitFor: 'none',
      }),
    );
    await new SessionStartAction(sessions).start(
      context({ workspace: '/w', prompt: 'p', permissions: 'auto', output: { schema: 'x' } }),
    );

    expect(sessions.opened[0]).toMatchObject({
      allow: [{ kind: 'shell', under: null, command: null }],
      outputSchema: { type: 'object', required: expect.arrayContaining(['status', 'remaining']) },
    });
    expect(sessions.opened[1]?.outputSchema).toBeNull();
  });

  it('fails a resumed step without its session, and reads a turn that says little', async () => {
    const sessions = new FakeWorkflowSessions();
    const start = new SessionStartAction(sessions);
    const fact = { kind: 'turn' as const, reference: 's', data: {} };

    expect(await start.resume(context({}), fact)).toMatchObject({
      kind: 'failed',
      error: { params: { cause: 'noSession' } },
    });
    const withSession = context(
      {},
      {
        run: run({
          steps: [aStep(1, { session: { id: 's', conversation: null, title: null } })],
        }),
      },
    );
    expect(await start.resume(withSession, fact)).toMatchObject({
      error: { kind: 'sessionFailed', params: { cause: 'unknown' } },
    });
    expect(
      await start.resume(withSession, { ...fact, data: { outcome: 'completed' } }),
    ).toMatchObject({ kind: 'succeeded', output: { text: null, costUsd: null } });

    const prompt = new SessionPromptAction(sessions);
    expect(await prompt.resume(context({}), fact)).toMatchObject({ kind: 'failed' });
    expect(await prompt.resume(withSession, { ...fact, kind: 'close' })).toMatchObject({
      kind: 'succeeded',
    });
    expect(
      await prompt.resume(
        context(
          {},
          {
            run: run({
              steps: [
                aStep(1, {
                  step: 'gone',
                  action: 'session.start',
                  session: { id: 's', conversation: null, title: null },
                }),
              ],
            }),
          },
        ),
        { ...fact, data: { outcome: 'completed', structured: { any: 1 } } },
      ),
    ).toMatchObject({ kind: 'succeeded', output: { structured: { any: 1 } } });
  });

  it('refuses to interrupt a session that is not the run’s', async () => {
    const control = new SessionControlAction('session.interrupt', new FakeWorkflowSessions());

    expect(await control.start(context({ session: 'S-other' }))).toMatchObject({
      kind: 'failed',
      error: { params: { cause: 'notRunSession' } },
    });
  });
});

describe('notify, decisions and child runs at their edges — plan 32, B-28', () => {
  it('fails a notify without a message, and keeps the evidence of a decision', async () => {
    await expect(new NotifyAction(new FakeNotifier()).start(context({}))).rejects.toThrow(
      MissingFieldError,
    );
    const desk = new FakeDesk();
    await new DecisionRequestAction(desk, new FixedClock(WORKFLOW_NOW)).start(
      context({ title: 'T', questions: [], evidence: [{ kind: 'session', ref: 's1' }] }),
    );
    expect(desk.opened[0]?.evidence).toEqual([{ kind: 'session', ref: 's1' }]);
  });

  it('wakes with what an answer brought, and nothing it did not', async () => {
    const decide = new DecisionRequestAction(new FakeDesk(), new FixedClock(WORKFLOW_NOW));

    expect(
      await decide.resume(context({}), {
        kind: 'decision',
        reference: 'd',
        data: { status: 'answered' },
      }),
    ).toEqual({
      kind: 'succeeded',
      output: { answers: [], lists: {}, by: null, from: null, note: null },
    });
  });

  it('fails when the switch holds the child, or the child is gone, and passes inputs as they are', async () => {
    const admitted: unknown[] = [];
    const entry = {
      definition: {
        inputs: [{ name: 'n', type: 'number', required: false, defaultValue: null, options: [] }],
      },
    };
    const held = new WorkflowRunAction(
      { named: () => entry } as unknown as TriggerIndex,
      {
        admit: (_entry: unknown, fact: unknown) => (
          admitted.push(fact),
          Promise.resolve({ kind: 'held' })
        ),
      } as unknown as WorkflowAdmission,
      { read: () => Promise.resolve(null) } as unknown as WorkflowRunRepository,
    );

    expect(
      await held.start(
        context({ workflow: 'Filho', inputs: { n: 3 } }, { run: run({ userId: WORKFLOW_OWNER }) }),
      ),
    ).toMatchObject({
      kind: 'failed',
      error: { kind: 'limitExceeded', params: { limit: 'held' } },
    });
    expect(admitted[0]).toMatchObject({ inputs: { n: 3 } });
    await held.start(context({ workflow: 'Filho' }));
    expect(admitted[1]).toMatchObject({ inputs: {} });
    expect(
      await held.resume(context({}), { kind: 'run', reference: 'gone', data: {} }),
    ).toMatchObject({ error: { params: { cause: 'childRun', status: 'gone' } } });
  });
});
