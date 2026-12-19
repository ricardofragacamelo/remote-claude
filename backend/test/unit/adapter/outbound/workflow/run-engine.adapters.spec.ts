import { describe, expect, it } from 'vitest';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  AuditWorkflowTrail,
  BusRunEvents,
  RegistryRunSessions,
  WORKFLOW_RUN_CHANGED,
  WORKFLOW_RUN_FINISHED,
  WORKFLOW_RUN_NOTICE,
} from '@adapter/outbound/workflow/run-engine.adapters';
import { WorkflowRunListeners } from '@adapter/outbound/workflow/workflow-run.listeners';
import { WORKFLOW_RUN_ADMITTED } from '@adapter/outbound/workflow/workflow-observers';
import {
  NotifyOnWorkflowRun,
  WatchersRunAudience,
} from '@adapter/outbound/notification/workflow-run-notice.listener';
import { WorkflowsHealthCheck } from '@adapter/outbound/health/workflows.check';
import { toRunSummary } from '@application/workflow';
import type { RecordAuditEventUseCase } from '@application/audit';
import type { NotifyWorkflowRunUseCase } from '@application/notification';
import { SessionRegistry } from '@application/session';
import { WorkflowRunWatchers } from '@application/workflow';
import type {
  StoredRun,
  WaitFact,
  WorkflowInstallation,
  WorkflowRunExecutor,
  WorkflowRunRemediations,
} from '@application/workflow';
import type { DecisionView } from '@application/decision';
import {
  aConversation,
  aSession,
  RecordingHandle,
} from '../../../../support/builders/session.builder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const AT = new Date('2026-12-07T10:00:00.000Z');

const RUN = {
  id: 'run-1',
  userId: 'auth|owner',
  workflowId: 'wf-1',
  versionId: 'v-1',
  version: 1,
  workflowName: 'Revisar',
  origin: 'native',
  trigger: { on: 'manual' },
  inputs: { secret: 'never logged' },
  status: 'succeeded',
  position: null,
  depth: 0,
  parentRunId: null,
  limits: { maxCostUsd: '2.00' },
  costAmount: '0.5',
  costUnit: 'usd',
  sessions: 1,
  summary: null,
  locale: null,
  createdAt: AT,
  startedAt: AT,
  finishedAt: new Date(AT.getTime() + 5_000),
  rowVersion: 3,
  steps: [],
  items: [],
  remediations: [],
  decisions: [],
  wait: null,
} as unknown as StoredRun;

describe('what the engine says — plan 32, B-24', () => {
  it('logs each move in debug with ids, states and sizes, and nothing of the inputs — S-119', () => {
    const log = new RecordingLogger();
    const emitter = new EventEmitter2();
    const changed: unknown[] = [];
    emitter.on(WORKFLOW_RUN_CHANGED, (run) => changed.push(run));
    const events = new BusRunEvents(emitter, log.logger);
    events.transitioned(RUN, 'running', 'ended', { steps: [1], remediation: false });
    events.acting(RUN, 'a', 'notify');
    events.acted(RUN, 'a', 'succeeded');

    const lines = [...log.withOp('workflow.transition'), ...log.withOp('workflow.action')];
    expect(lines.map((line) => line.level)).toEqual(['debug', 'debug', 'debug']);
    expect(lines[0]).toMatchObject({
      runId: 'run-1',
      from: 'running',
      status: 'succeeded',
      steps: 0,
    });
    expect(JSON.stringify(log.lines)).not.toContain('never logged');
    expect(changed).toEqual([{ run: RUN, steps: [1], remediation: false }]);
  });

  it('puts the end on the bus with ids only, and a notice for the notification module — S-122', () => {
    const log = new RecordingLogger();
    const emitter = new EventEmitter2();
    const heard: unknown[] = [];
    emitter.on(WORKFLOW_RUN_FINISHED, (event) => heard.push(event));
    emitter.on(WORKFLOW_RUN_NOTICE, (notice) => heard.push(notice));
    const events = new BusRunEvents(emitter, log.logger);
    events.finished(RUN);
    events.notice({
      kind: 'runFinished',
      runId: 'run-1',
      userId: 'auth|owner',
      workflowName: 'W',
      steps: 2,
    });
    events.crashed('run-1', new Error('boom'));

    expect(heard[0]).toEqual({
      runId: 'run-1',
      userId: 'auth|owner',
      workflowId: 'wf-1',
      status: 'succeeded',
      depth: 0,
      parentRunId: null,
    });
    expect(heard[1]).toMatchObject({ kind: 'runFinished' });
    expect(log.withOp('workflow.executor')[0]?.level).toBe('warn');
  });

  it('interrupts a live session of a run, and knows which engines resume', async () => {
    const registry = new SessionRegistry(10, new FixedClock(AT));
    const session = aSession();
    const handle = new RecordingHandle();
    registry.add({ session, handle, conversation: aConversation() });
    const installation = {
      engines: () =>
        new Map([
          ['claude', { resume: true }],
          ['other', { resume: false }],
        ]),
    } as unknown as WorkflowInstallation;
    const log = new RecordingLogger();
    const sessions = new RegistryRunSessions(registry, installation, log.logger);

    await sessions.interrupt(session.id.value);
    await sessions.interrupt('gone');
    await sessions.interrupt('01JDZZZZZZZZZZZZZZZZZZZZZZ');

    expect(handle.interrupts).toBe(1);
    expect(sessions.canResume('claude')).toBe(true);
    expect(sessions.canResume('other')).toBe(false);
    expect(sessions.canResume('unknown')).toBe(false);
    expect(log.withOp('workflow.session.interrupt').map((line) => line['live'])).toEqual([
      true,
      undefined,
      false,
      false,
    ]);
  });

  it('writes the facts of the workflows in the account trail — S-118', async () => {
    const written: unknown[] = [];
    const trail = new AuditWorkflowTrail({
      execute: (command: unknown) => (written.push(command), Promise.resolve('e1')),
    } as unknown as RecordAuditEventUseCase);
    await trail.record({
      userId: 'auth|owner',
      kind: 'workflow.triggered',
      subjectId: 'wf-1',
      subjectLabel: 'Revisar',
      details: { from: 'mobile' },
      at: AT,
    });

    expect(written).toMatchObject([
      {
        kind: 'workflow.triggered',
        subjectId: 'wf-1',
        subjectLabel: 'Revisar',
        details: { from: 'mobile' },
        at: AT,
      },
    ]);
  });
});

describe('what the executor hears on the bus — plan 32, B-19…B-21', () => {
  function heard() {
    const calls: unknown[] = [];
    const executor = {
      kick: (runId: string) => calls.push(['kick', runId]),
      recordCost: (runId: string, sessionId: string, amount: string) => (
        calls.push(['cost', runId, sessionId, amount]),
        Promise.resolve()
      ),
      wake: (runId: string, fact: WaitFact) => (
        calls.push(['wake', runId, fact.kind, fact.reference]),
        Promise.resolve(true)
      ),
      capacityFreed: () => (calls.push(['capacity']), Promise.resolve()),
    } as unknown as WorkflowRunExecutor;
    const log = new RecordingLogger();
    return { listeners: new WorkflowRunListeners(executor, log.logger), calls, log };
  }

  const subject = (workflowRunId: string | null) => ({
    id: 's1',
    userId: 'auth|owner',
    workspace: '/w',
    engine: 'claude',
    conversation: null,
    origin: 'workflow' as const,
    workflowRunId,
    item: null,
    depth: 1,
  });

  const turn = (workflowRunId: string | null, costUsd: string | null) => ({
    name: 'session.turnCompleted' as const,
    eventId: 'e1',
    at: AT,
    session: subject(workflowRunId),
    turn: {
      turnId: 't1',
      outcome: 'success',
      costUsd,
      durationMs: 10,
      structured: null,
      outputInvalid: false,
    },
    lastMessage: 'pronto',
  });

  it('kicks a run admitted, and hands the cost and the turn of a session of a run over', async () => {
    const { listeners, calls } = heard();
    listeners.onAdmitted('run-1');
    await listeners.onTurn(turn('run-1', '0.25'));
    await listeners.onTurn(turn('run-2', null));
    await listeners.onClosed({
      name: 'session.closed',
      eventId: 'e2',
      at: AT,
      session: subject('run-1'),
      reason: 'crashed',
    });

    expect(calls).toEqual([
      ['kick', 'run-1'],
      ['cost', 'run-1', 's1', '0.25'],
      ['wake', 'run-1', 'turn', 's1'],
      ['wake', 'run-2', 'turn', 's1'],
      ['wake', 'run-1', 'close', 's1'],
      ['capacity'],
    ]);
    expect(WORKFLOW_RUN_ADMITTED).toBe('workflow.runAdmitted');
  });

  it('ignores a fact of a session no run opened, and logs a failure without throwing', async () => {
    const { listeners, calls, log } = heard();
    await listeners.onTurn(turn(null, '1'));
    await listeners.onClosed({
      name: 'session.closed',
      eventId: 'e2',
      at: AT,
      session: subject(null),
      reason: 'x',
    });
    // Any session that closed gave a slot back, a run's or not (S-132).
    expect(calls).toEqual([['capacity']]);

    const failing = new WorkflowRunListeners(
      { recordCost: () => Promise.reject(new Error('db')) } as unknown as WorkflowRunExecutor,
      log.logger,
    );
    await expect(failing.onTurn(turn('run-1', '1'))).resolves.toBeUndefined();
    expect(log.withOp('workflow.fact').some((line) => line.level === 'warn')).toBe(true);
  });
});

describe('the refusals of a turn and the answer of an escalation — plan 34, S-74, B-18', () => {
  const session = (workflowRunId: string | null) => ({
    id: 's1',
    userId: 'auth|owner',
    workspace: '/w',
    engine: 'claude',
    conversation: null,
    origin: 'workflow' as const,
    workflowRunId,
    item: null,
    depth: 1,
  });
  const tool = (workflowRunId: string | null, status: string, kind: string | null) => ({
    name: 'tool.completed' as const,
    eventId: 'e',
    at: AT,
    session: session(workflowRunId),
    tool: { toolUseId: 't', kind, status },
  });
  const turnOf = () => ({
    name: 'session.turnCompleted' as const,
    eventId: 'e1',
    at: AT,
    session: session('run-1'),
    turn: {
      turnId: 't1',
      outcome: 'success',
      costUsd: null,
      durationMs: 1,
      structured: null,
      outputInvalid: false,
    },
    lastMessage: 'ok',
  });

  it('hands the tools refused in the turn over with it, once', async () => {
    const woken: unknown[] = [];
    const executor = {
      wake: (_runId: string, fact: WaitFact) => (
        woken.push(fact.data['denied']),
        Promise.resolve(true)
      ),
    } as unknown as WorkflowRunExecutor;
    const listeners = new WorkflowRunListeners(executor, new RecordingLogger().logger);
    listeners.onTool(tool('run-1', 'denied', 'file.write'));
    listeners.onTool(tool('run-1', 'denied', null));
    listeners.onTool(tool('run-1', 'completed', 'file.read'));
    listeners.onTool(tool(null, 'denied', 'file.write'));
    await listeners.onTurn(turnOf());
    await listeners.onTurn(turnOf());

    expect(woken).toEqual([['file.write', 'unknown'], []]);
  });

  it('applies the remediation an escalation was answered with, and nothing for one withdrawn', async () => {
    const applied: unknown[] = [];
    const remediations = {
      apply: (request: unknown) => (applied.push(request), Promise.resolve()),
    } as unknown as WorkflowRunRemediations;
    const listeners = new WorkflowRunListeners(
      {} as WorkflowRunExecutor,
      new RecordingLogger().logger,
      remediations,
    );
    const escalation = (status: string, answer: unknown[], from: string | null) =>
      ({
        id: 'd-9',
        userId: 'auth|owner',
        source: 'workflow',
        sourceRef: { runId: 'run-1', seq: 7, escalation: true },
        status,
        answer,
        answeredBy: 'auth|owner',
        answeredFrom: from,
      }) as unknown as DecisionView;
    await listeners.onDecisionAnswered(
      escalation(
        'answered',
        [{ questionId: 'remediation', selected: ['retryWithGuidance'], text: 'x' }],
        null,
      ),
    );
    await listeners.onDecisionAnswered(
      escalation(
        'answered',
        [{ questionId: 'remediation', selected: ['skipItem'], text: null }],
        'mobile',
      ),
    );
    await listeners.onDecisionSuperseded(escalation('superseded', [], null));
    await listeners.onDecisionAnswered(escalation('answered', [], null));
    await listeners.onDecisionAnswered(
      escalation('answered', [{ questionId: 'remediation', selected: [], text: null }], null),
    );

    expect(applied).toEqual([
      {
        runId: 'run-1',
        userId: 'auth|owner',
        error: 7,
        action: 'retryWithGuidance',
        text: 'x',
        from: 'web',
      },
      {
        runId: 'run-1',
        userId: 'auth|owner',
        error: 7,
        action: 'skipItem',
        text: null,
        from: 'mobile',
      },
    ]);
  });
});

describe('the notices of the runs, sent — plan 32, B-24', () => {
  it('reads who watches from the registry of the workflows — S-121', () => {
    const watchers = new WorkflowRunWatchers();
    watchers.watch('c1', 'w1', 'auth|owner', 'run-1');
    const audience = new WatchersRunAudience(watchers);

    expect(audience.isWatchingRun('auth|owner', 'run-1')).toBe(true);
    expect(audience.isWatchingRun('auth|owner', 'run-2')).toBe(false);
  });

  it('hands a notice to the use case without waiting, and logs what came of it', async () => {
    const log = new RecordingLogger();
    const told: unknown[] = [];
    const ok = new NotifyOnWorkflowRun(
      {
        execute: (push: unknown) => (
          told.push(push),
          Promise.resolve({ kept: true, pushed: 1, silenced: false })
        ),
      } as unknown as NotifyWorkflowRunUseCase,
      log.logger,
    );
    ok.handle({
      kind: 'runFailed',
      runId: 'run-1',
      userId: 'auth|owner',
      workflowName: 'W',
      steps: 2,
    });
    const failing = new NotifyOnWorkflowRun(
      { execute: () => Promise.reject(new Error('down')) } as unknown as NotifyWorkflowRunUseCase,
      log.logger,
    );
    failing.handle({
      kind: 'runFailed',
      runId: 'run-2',
      userId: 'auth|owner',
      workflowName: 'W',
      steps: 2,
    });
    await new Promise((resolve) => setImmediate(resolve));

    expect(told).toHaveLength(1);
    expect(log.withOp('push.send').map((line) => line.level)).toEqual(['debug', 'warn']);
  });

  it('tells the owner of a folder lost, and logs a failure to', async () => {
    const log = new RecordingLogger();
    const lost: unknown[] = [];
    const ok = new NotifyOnWorkflowRun(
      {
        watchLost: (...args: unknown[]) => (lost.push(args), Promise.resolve()),
      } as unknown as NotifyWorkflowRunUseCase,
      log.logger,
    );
    ok.lost({ userId: 'auth|owner', workflowId: 'wf-1', folder: '/srv/app' });
    const failing = new NotifyOnWorkflowRun(
      { watchLost: () => Promise.reject(new Error('db')) } as unknown as NotifyWorkflowRunUseCase,
      log.logger,
    );
    failing.lost({ userId: 'auth|owner', workflowId: 'wf-2', folder: '/srv/x' });
    await new Promise((resolve) => setImmediate(resolve));

    expect(lost).toHaveLength(1);
    expect(log.withOp('notification.record').map((line) => line.level)).toEqual(['debug', 'warn']);
  });

  it('tells the owner of a missed time of a schedule, and logs a failure to — plan 37, S-85', async () => {
    const log = new RecordingLogger();
    const told: unknown[] = [];
    const miss = {
      at: new Date('2026-12-18T11:00:00.000Z'),
      reason: 'paused',
      skipped: 0,
    } as const;
    const ok = new NotifyOnWorkflowRun(
      {
        scheduleMissed: (...args: unknown[]) => (told.push(args), Promise.resolve()),
      } as unknown as NotifyWorkflowRunUseCase,
      log.logger,
    );
    ok.scheduleMissed({ userId: 'auth|owner', workflowId: 'wf-1', workflow: 'Nightly', miss });
    const failing = new NotifyOnWorkflowRun(
      {
        scheduleMissed: () => Promise.reject(new Error('db')),
      } as unknown as NotifyWorkflowRunUseCase,
      log.logger,
    );
    failing.scheduleMissed({ userId: 'auth|owner', workflowId: 'wf-2', workflow: 'W', miss });
    await new Promise((resolve) => setImmediate(resolve));

    expect(told).toEqual([[expect.anything(), 'wf-1', { workflow: 'Nightly', ...miss }]]);
    expect(
      log.withOp('notification.record').filter((line) => line['kind'] === 'workflowScheduleMissed'),
    ).toHaveLength(2);
  });
});

describe('the diagnostic and the payload of the runs — plan 32, B-23, B-24', () => {
  it('says the active runs and the refusals; each user their own runs, the operator the reasons', async () => {
    const check = new WorkflowsHealthCheck({
      census: () =>
        Promise.resolve({
          active: [
            { userId: 'u1', status: 'running' },
            { userId: 'u1', status: 'waiting' },
            { userId: 'u2', status: 'queued' },
          ],
          discards: { rate: 2, depth: 1 },
          recent: [{ workflowId: 'w', reason: 'rate', at: AT.toISOString() }],
          parked: [
            { userId: 'u1', runId: 'r1', item: 2, since: AT.toISOString(), kind: 'question' },
          ],
          refusedImports: [
            { userId: 'u1', from: 'upload', reason: 'unsafeEntry', at: AT.toISOString() },
            { userId: 'u3', from: 'text', reason: 'notYaml', at: AT.toISOString() },
            { userId: 'u3', from: 'folder', reason: 'mediaType', at: AT.toISOString() },
            {
              userId: 'u4',
              from: 'runs',
              reason: 'WORKFLOW_RUN_IMPORT_REJECTED',
              bytes: 12,
              at: AT.toISOString(),
            },
          ],
        }),
    });
    const outcome = await check.run();

    expect(outcome).toMatchObject({
      status: 'ok',
      messageKey: 'diagnostics.check.workflows',
      params: { active: 3, discarded: 3, parked: 1 },
      operator: { details: { discards: { rate: 2, depth: 1 }, refusedImports: 4 } },
    });
    expect(outcome.owned?.get('u1')).toEqual({
      details: {
        mine: 2,
        parked: [{ runId: 'r1', item: 2, since: AT.toISOString(), kind: 'question' }],
        refusedImports: [{ from: 'upload', reason: 'unsafeEntry', at: AT.toISOString() }],
      },
    });
    expect(outcome.owned?.get('u3')?.details?.['refusedImports']).toHaveLength(2);
    // An import of runs says its size too (plan 33, S-108).
    expect(outcome.owned?.get('u4')?.details?.['refusedImports']).toEqual([
      { from: 'runs', reason: 'WORKFLOW_RUN_IMPORT_REJECTED', bytes: 12, at: AT.toISOString() },
    ]);
  });

  it('draws the head of a run as the contract says it, running or ended', () => {
    expect(toRunSummary(RUN, AT)).toEqual({
      id: 'run-1',
      workflowId: 'wf-1',
      workflowName: 'Revisar',
      version: 1,
      status: 'succeeded',
      trigger: 'manual',
      startedAt: AT.toISOString(),
      finishedAt: new Date(AT.getTime() + 5_000).toISOString(),
      cost: { amount: '0.5', unit: 'usd', budget: '2.00' },
      position: null,
      origin: 'native',
      sessions: 1,
      durationMs: 5_000,
    });
    const running = toRunSummary(
      {
        ...RUN,
        status: 'running',
        finishedAt: null,
        limits: {},
        trigger: {},
        position: { step: 'a', seq: 2, attempt: 1 },
      },
      new Date(AT.getTime() + 1_000),
    );
    expect(running).toMatchObject({
      durationMs: 1_000,
      trigger: '',
      cost: { budget: null },
      position: { step: 'a', seq: 2, item: null, attempt: 1, since: AT.toISOString() },
    });
    expect(toRunSummary({ ...RUN, startedAt: null, finishedAt: null }, AT).durationMs).toBeNull();
    expect(
      toRunSummary({ ...RUN, position: { step: 'a', seq: 1, since: 'then' } }, AT).position?.since,
    ).toBe('then');
  });
});
