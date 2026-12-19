import { EventEmitter2 } from '@nestjs/event-emitter';
import { describe, expect, it } from 'vitest';

import {
  approvalOf,
  SessionModuleWorkflowSessions,
} from '@adapter/outbound/workflow/session-module.workflow-sessions';
import {
  DecisionModuleDecisionDesk,
  questionOf,
} from '@adapter/outbound/workflow/decision-module.decision-desk';
import { NotificationWorkflowNotifier } from '@adapter/outbound/notification/workflow-notifier.adapter';
import { WorkflowRunListeners } from '@adapter/outbound/workflow/workflow-run.listeners';
import {
  BusWorkflowNotices,
  WORKFLOW_DEFINITION_CHANGED,
} from '@adapter/outbound/workflow/workflow-observers';
import type {
  DecisionView,
  CloseDecisionUseCase,
  OpenDecisionUseCase,
  ReadDecisionsUseCase,
} from '@application/decision';
import type { NotifyWorkflowRunUseCase } from '@application/notification';
import type {
  CloseSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  PromptSessionUseCase,
  SessionRegistry,
  StartSessionUseCase,
} from '@application/session';
import { WorkflowActionRegistry, WorkflowSessionNoCapacityError } from '@application/workflow';
import type { WaitFact, WorkflowRunExecutor, WorkflowSessionOpening } from '@application/workflow';
import { SessionLimitReachedError } from '@domain/session';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const OPENING: WorkflowSessionOpening = {
  userId: 'auth|owner',
  runId: 'run-1',
  item: null,
  depth: 1,
  workspace: '/srv/projects/app',
  engine: null,
  model: 'claude-sonnet-5',
  effort: 'high',
  permissions: 'auto',
  allow: [{ kind: 'shell', under: null, command: 'pnpm test*' }],
  outputSchema: { type: 'object' },
  resume: null,
};

function sessionsAdapter(start: (command: unknown) => Promise<unknown>) {
  const calls: unknown[] = [];
  const log = new RecordingLogger();
  const live = new Map<string, { session: { ownerId: { value: string } } }>([
    ['01JDS0000000000000000000S1', { session: { ownerId: { value: 'auth|owner' } } }],
  ]);
  const adapter = new SessionModuleWorkflowSessions(
    {
      execute: (command: unknown) => (calls.push(['start', command]), start(command)),
    } as unknown as StartSessionUseCase,
    {
      execute: (id: string, text: string) => {
        calls.push(['prompt', id, text]);
        return Promise.resolve(() => calls.push(['sent', id]));
      },
    } as unknown as PromptSessionUseCase,
    {
      execute: (id: string) => (calls.push(['interrupt', id]), Promise.resolve()),
    } as unknown as InterruptSessionUseCase,
    {
      execute: (id: string) => (calls.push(['close', id]), Promise.resolve()),
    } as unknown as CloseSessionUseCase,
    { find: (id: { value: string }) => live.get(id.value) ?? null } as unknown as SessionRegistry,
    { default: { engine: { value: 'claude' } } } as unknown as EngineRegistry,
    log.logger,
  );
  return { adapter, calls, log };
}

const STARTED = {
  session: { id: { value: '01JDS0000000000000000000S1' }, model: 'opus' },
  conversation: { ref: { engine: { value: 'claude' }, id: 'conv-1' } },
  applied: { effort: 'high' },
};

describe('the sessions of a run, through the session module — plan 32, B-26, B-27', () => {
  it('opens with the run as origin, the profile’s mode and policy, the list frozen', async () => {
    const { adapter, calls } = sessionsAdapter(() => Promise.resolve(STARTED));
    const opened = await adapter.open(OPENING);

    // The agent in force, the configured defaults resolved (plan 42, D-16).
    expect(opened).toEqual({
      sessionId: '01JDS0000000000000000000S1',
      conversation: { engine: 'claude', id: 'conv-1' },
      agent: { engine: 'claude', model: 'opus', effort: 'high' },
    });
    expect(calls[0]).toEqual([
      'start',
      expect.objectContaining({
        workspacePath: '/srv/projects/app',
        permissionMode: null,
        engine: null,
        resumeFrom: null,
        effort: 'high',
        openedFrom: 'web',
        startedBy: { kind: 'workflow', runId: 'run-1', item: null, depth: 1 },
        outputSchema: { type: 'object' },
        approval: { policy: 'human', allow: OPENING.allow },
      }),
    ]);
  });

  it('maps each profile to its mode and policy — S-134…S-137, S-239', () => {
    expect(approvalOf({ ...OPENING, permissions: 'ask-human' })).toEqual({
      policy: 'human',
      allow: [],
    });
    expect(approvalOf({ ...OPENING, permissions: 'rules-then-human' }).policy).toBe('human');
    expect(approvalOf({ ...OPENING, permissions: 'rules-only' }).policy).toBe('rulesOnly');
    expect(approvalOf({ ...OPENING, permissions: 'read-only' })).toEqual({
      policy: 'rulesOnly',
      allow: [],
    });
  });

  it('opens read-only sessions in the read-only mode, and resumes on the engine it can name', async () => {
    const { adapter, calls } = sessionsAdapter(() => Promise.resolve(STARTED));
    await adapter.open({
      ...OPENING,
      permissions: 'read-only',
      resume: { engine: null, id: 'c-9' },
    });
    await adapter.open({ ...OPENING, engine: 'other', resume: { engine: null, id: 'c-9' } });
    await adapter.open({ ...OPENING, resume: { engine: 'third', id: 'c-9' } });

    expect(calls.map((call) => (call as [string, Record<string, unknown>])[1])).toEqual([
      expect.objectContaining({
        permissionMode: 'readOnly',
        resumeFrom: { engine: 'claude', id: 'c-9' },
      }),
      expect.objectContaining({ resumeFrom: { engine: 'other', id: 'c-9' } }),
      expect.objectContaining({ resumeFrom: { engine: 'third', id: 'c-9' } }),
    ]);
  });

  it('says there is no slot as the workflow’s own refusal, and lets any other through — S-132', async () => {
    const full = sessionsAdapter(() => Promise.reject(new SessionLimitReachedError(2)));
    await expect(full.adapter.open(OPENING)).rejects.toBeInstanceOf(WorkflowSessionNoCapacityError);

    const broken = sessionsAdapter(() => Promise.reject(new TypeError('spawn')));
    await expect(broken.adapter.open(OPENING)).rejects.toBeInstanceOf(TypeError);
    expect(broken.log.withOp('workflow.session').length).toBeGreaterThan(0);
  });

  it('prompts, interrupts and closes through the use cases, and knows what is live', async () => {
    const { adapter, calls, log } = sessionsAdapter(() => Promise.resolve(STARTED));
    await adapter.prompt('01JDS0000000000000000000S1', 'auth|owner', 'olá');
    await adapter.interrupt('01JDS0000000000000000000S1', 'auth|owner');
    await adapter.close('01JDS0000000000000000000S1', 'auth|owner');

    expect(calls).toEqual([
      ['prompt', '01JDS0000000000000000000S1', 'olá'],
      ['sent', '01JDS0000000000000000000S1'],
      ['interrupt', '01JDS0000000000000000000S1'],
      ['close', '01JDS0000000000000000000S1'],
    ]);
    expect(adapter.isLive('01JDS0000000000000000000S1', 'auth|owner')).toBe(true);
    expect(adapter.isLive('01JDS0000000000000000000S1', 'auth|other')).toBe(false);
    expect(adapter.isLive('01JDS0000000000000000000S2', 'auth|owner')).toBe(false);
    expect(adapter.isLive('not an id', 'auth|owner')).toBe(false);
    expect(log.withOp('workflow.session').some((line) => line.msg.includes('not one'))).toBe(true);
  });
});

describe('the box of decisions, as a run opens one — plan 32, B-28, D-27', () => {
  it('draws the keys of a question and its options the engine wrote — plan 34, D-41', () => {
    expect(
      questionOf(
        {
          prompt: 'k.prompt',
          promptKey: 'k.prompt',
          promptParams: { command: 'npm test' },
          options: [{ id: 'no', label: 'k.no', labelKey: 'k.no' }, 'Sim'],
        },
        0,
      ),
    ).toMatchObject({
      promptKey: 'k.prompt',
      promptParams: { command: 'npm test' },
      options: [{ id: 'no', labelKey: 'k.no' }, { label: 'Sim' }],
    });
    expect(questionOf({ prompt: 'p', options: ['A', 'B'] }, 0)).not.toHaveProperty('promptKey');
  });

  it('draws a list with its items and its warning — plan 34, S-36', () => {
    expect(
      questionOf(
        { prompt: 'Lotes?', kind: 'list', items: ['a'], itemsMax: 50, itemsNotice: 'tooMany' },
        0,
      ),
    ).toMatchObject({ kind: 'list', items: ['a'], itemsMax: 50, itemsNotice: 'tooMany' });
    const plain = questionOf(
      { prompt: 'Lotes?', kind: 'list', items: 'x', itemsNotice: 'nope' },
      0,
    );
    expect(plain).not.toHaveProperty('items');
    expect(plain).not.toHaveProperty('itemsMax');
    expect(plain).not.toHaveProperty('itemsNotice');
    expect(
      questionOf({ prompt: 'Lotes?', kind: 'list', items: [], itemsNotice: 'empty' }, 0),
    ).toMatchObject({
      itemsNotice: 'empty',
    });
  });

  it('draws the questions as the box takes them', () => {
    expect(
      questionOf(
        {
          prompt: 'Qual?',
          options: ['A', { label: 'B', id: 'b', description: 'd', needsText: true }],
          recommendation: { option: 'A', why: 'porque', confidence: 'high' },
          allowOther: true,
        },
        0,
      ),
    ).toEqual({
      id: 'q1',
      prompt: 'Qual?',
      kind: 'single',
      options: [
        {
          id: 'o1',
          label: 'A',
          description: null,
          consequence: null,
          needsText: false,
          prefill: null,
        },
        {
          id: 'b',
          label: 'B',
          description: 'd',
          consequence: null,
          needsText: true,
          prefill: null,
        },
      ],
      allowOther: true,
      recommendation: { option: 'o1', why: 'porque', confidence: 'high' },
    });
    expect(
      questionOf(
        {
          id: 'many',
          prompt: 'Quais?',
          kind: 'multi',
          options: ['A', 'B'],
          recommendation: { options: ['B', 'zz'], text: 't', why: 'w' },
        },
        1,
      ),
    ).toMatchObject({
      id: 'many',
      kind: 'multi',
      recommendation: { options: ['o2', 'zz'], text: 't', why: 'w', confidence: 'medium' },
    });
    expect(questionOf({ prompt: 'Diga' }, 2)).toMatchObject({
      id: 'q3',
      kind: 'text',
      options: [],
      recommendation: null,
    });
    expect(questionOf({}, 3)).toMatchObject({ prompt: '', recommendation: null });
  });

  it('opens with the run as source and the entry of the step as key, and reads them back', async () => {
    const opened: unknown[] = [];
    const log = new RecordingLogger();
    const view = (id: string, status: string): DecisionView =>
      ({
        id,
        title: 'T',
        status,
        answer: [{ questionId: 'q1', selected: ['o1'], text: null, other: null }],
        answeredBy: 'user',
        answeredFrom: 'web',
        answeredAt: new Date('2026-12-07T10:00:00.000Z'),
      }) as unknown as DecisionView;
    const desk = new DecisionModuleDecisionDesk(
      {
        execute: (opening: unknown) => (opened.push(opening), Promise.resolve(view('d-1', 'open'))),
      } as unknown as OpenDecisionUseCase,
      {
        one: (_user: unknown, id: string) =>
          id === 'gone'
            ? Promise.reject(new Error('gone'))
            : Promise.resolve(view(id, id === 'd-2' ? 'answered' : 'open')),
      } as unknown as ReadDecisionsUseCase,
      log.logger,
      {
        supersede: (id: string, reason: string) => {
          superseded.push([id, reason]);
          return Promise.resolve({});
        },
      } as unknown as CloseDecisionUseCase,
    );
    const superseded: [string, string][] = [];
    await desk.supersede('d-9', 'remedied');
    expect(superseded).toEqual([['d-9', 'remedied']]);
    const id = await desk.open({
      userId: 'auth|owner',
      runId: 'run-1',
      workflowName: 'W',
      step: 'ask',
      seq: 3,
      attempt: 2,
      title: 'T',
      context: null,
      questions: [{ prompt: 'Q' }],
      evidence: [{ kind: 'session', ref: 's1' }],
      blocks: 'run',
      deadline: null,
      onDeadline: null,
    });

    expect(id).toBe('d-1');
    expect(opened[0]).toMatchObject({
      source: 'workflow',
      sourceRef: { runId: 'run-1', workflow: 'W', step: 'ask', seq: 3 },
      idempotencyKey: 'workflow:run-1:3:2',
      evidence: [{ kind: 'session', ref: 's1' }],
    });
    expect(opened[0]).not.toHaveProperty('titleKey');
    await desk.open({
      userId: 'auth|owner',
      runId: 'run-1',
      workflowName: 'W',
      step: 'check',
      seq: 4,
      attempt: 1,
      title: 'k.title',
      titleKey: 'k.title',
      titleParams: { command: 'npm test' },
      context: null,
      questions: [{ prompt: 'Q' }],
      evidence: [],
      blocks: 'run',
      deadline: null,
      onDeadline: null,
    });
    expect(opened[1]).toMatchObject({ titleKey: 'k.title', titleParams: { command: 'npm test' } });
    const facts = await desk.read('auth|owner', ['d-1', 'gone', 'd-2']);
    expect(facts.map((fact) => [fact.id, fact.status, fact.answers === null])).toEqual([
      ['d-1', 'open', true],
      ['d-2', 'answered', false],
    ]);
    expect(log.withOp('workflow.decision').some((line) => line.msg.includes('no longer'))).toBe(
      true,
    );
  });
});

describe('notify, through the notification module — plan 32, B-28', () => {
  it('registers the action and hands the message over', async () => {
    const registry = new WorkflowActionRegistry();
    const sent: unknown[] = [];
    const log = new RecordingLogger();
    const notifier = new NotificationWorkflowNotifier(
      {
        message: (message: unknown) => (sent.push(message), Promise.resolve(['center'] as const)),
      } as unknown as NotifyWorkflowRunUseCase,
      registry,
      log.logger,
    );
    notifier.onModuleInit();

    expect(registry.actions()).toEqual(['notify']);
    const reached = await notifier.notify({
      userId: 'auth|owner',
      runId: 'run-1',
      seq: 1,
      workflowName: 'W',
      message: 'oi',
      severity: 'info',
      channels: ['center'],
    });
    expect(reached).toEqual(['center']);
    expect(sent[0]).toMatchObject({ userId: { value: 'auth|owner' }, message: 'oi' });
    expect(log.withOp('notification.record')).toHaveLength(2);
  });
});

describe('what a run hears of decisions, children and slots — plan 32, B-26, B-28', () => {
  function heard() {
    const calls: unknown[] = [];
    const executor = {
      wake: (runId: string, fact: WaitFact) => (
        calls.push(['wake', runId, fact.kind, fact.reference, fact.data]),
        Promise.resolve(true)
      ),
      capacityFreed: () => (calls.push(['capacity']), Promise.resolve()),
    } as unknown as WorkflowRunExecutor;
    return { listeners: new WorkflowRunListeners(executor, new RecordingLogger().logger), calls };
  }

  const decision = (
    source: string,
    sourceRef: Record<string, unknown> | null,
    status = 'answered',
  ) =>
    ({
      id: 'd-1',
      source,
      sourceRef,
      status,
      answer: [],
      answeredBy: 'user',
      answeredFrom: 'mobile',
    }) as unknown as DecisionView;

  it('wakes the run that opened a decision with its answer, or its end — S-141', async () => {
    const { listeners, calls } = heard();
    await listeners.onDecisionAnswered(decision('workflow', { runId: 'run-1' }));
    await listeners.onDecisionSuperseded(decision('workflow', { runId: 'run-1' }, 'expired'));
    await listeners.onDecisionAnswered(decision('explicit', { runId: 'run-1' }));
    await listeners.onDecisionAnswered(decision('workflow', null));

    expect(calls).toEqual([
      [
        'wake',
        'run-1',
        'decision',
        'd-1',
        { status: 'answered', answers: [], by: 'user', from: 'mobile' },
      ],
      [
        'wake',
        'run-1',
        'decision',
        'd-1',
        { status: 'expired', answers: [], by: 'user', from: 'mobile' },
      ],
    ]);
  });

  it('wakes the parent of a child run that ended, and nothing for a run without one — S-144', async () => {
    const { listeners, calls } = heard();
    const ended = {
      runId: 'child',
      userId: 'u',
      workflowId: 'w',
      status: 'succeeded' as const,
      depth: 2,
    };
    await listeners.onRunFinished({ ...ended, parentRunId: 'parent' });
    await listeners.onRunFinished({ ...ended, parentRunId: null });

    expect(calls).toEqual([['wake', 'parent', 'run', 'child', { status: 'succeeded' }]]);
  });
});

describe('a change of a workflow, said on the bus — plan 32, B-30', () => {
  it('carries who, which, what and the version', () => {
    const emitter = new EventEmitter2();
    const heard: unknown[] = [];
    emitter.on(WORKFLOW_DEFINITION_CHANGED, (event) => heard.push(event));
    new BusWorkflowNotices(emitter, new RecordingLogger().logger).changed('u', 'w', 'saved', 2);

    expect(heard).toEqual([{ userId: 'u', workflowId: 'w', change: 'saved', version: 2 }]);
  });
});
