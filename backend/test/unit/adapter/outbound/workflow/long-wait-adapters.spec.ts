import { describe, expect, it } from 'vitest';

import { pendingOf, subjectOf } from '@adapter/outbound/workflow/pending-interactions';
import { SessionModuleWorkflowSessions } from '@adapter/outbound/workflow/session-module.workflow-sessions';
import { WorkflowRunListeners } from '@adapter/outbound/workflow/workflow-run.listeners';
import { GrantSessionRuleUseCase, PermissionRegistry } from '@application/permission';
import type { PermissionRequestedEvent, PermissionResolvedEvent } from '@application/permission';
import type {
  CloseSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  PromptSessionUseCase,
  SessionRegistry,
  StartSessionUseCase,
} from '@application/session';
import { WorkflowSessionGoneError } from '@application/workflow';
import type { RunParking, WaitFact, WorkflowRunExecutor } from '@application/workflow';
import type { DecisionView } from '@application/decision';
import type { PermissionRequest } from '@domain/permission';
import { SessionId, SessionNotFoundError } from '@domain/session';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { TEST_PERMISSION_SETTINGS } from '../../../../support/builders/permission.builder';

const NOW = new Date('2026-12-11T10:00:00Z');
const SESSION = '01JDS0000000000000000000S1';

const tool = (kind: string, subject: Record<string, unknown>) => ({
  kind,
  label: { messageKey: 'x', params: {} },
  subject,
  changes: [],
  origin: { engine: 'claude', native: 'Write' },
});

const request = (overrides: Record<string, unknown>) =>
  ({
    id: 'req-1',
    sessionId: SessionId.create(SESSION),
    projectPath: '/srv/app',
    tool: tool('file.write', { paths: ['notas.txt'] }),
    interaction: null,
    ...overrides,
  }) as unknown as PermissionRequest;

describe('what a parked session asked, as the run keeps it — plan 34, B-24', () => {
  it('reads a question, a plan and a call with the pattern of its rule', () => {
    expect(
      pendingOf(
        request({
          interaction: {
            kind: 'question',
            malformed: false,
            questions: [
              {
                id: 'q1',
                header: 'h',
                prompt: 'Qual?',
                originalPrompt: 'Qual?',
                multiSelect: true,
                options: [{ label: 'a' }, { label: 'b' }],
              },
            ],
          },
        }),
      ),
    ).toEqual({
      requestId: 'req-1',
      kind: 'question',
      questions: [{ prompt: 'Qual?', multiSelect: true, options: ['a', 'b'] }],
    });
    expect(
      pendingOf(request({ interaction: { kind: 'plan', markdown: '# P', path: null } })),
    ).toEqual({
      requestId: 'req-1',
      kind: 'plan',
      plan: '# P',
    });
    expect(pendingOf(request({}))).toMatchObject({
      kind: 'permission',
      permission: { kind: 'file.write', subject: 'notas.txt', pattern: expect.any(String) },
    });
    expect(
      pendingOf(request({ tool: tool('shell', { command: 'make lint' }) }))?.permission?.subject,
    ).toBe('make lint');
    expect(pendingOf(request({ tool: tool('web.fetch', {}) }))).toBeNull();
    expect(
      [
        { url: 'https://a' },
        { pattern: '*.ts' },
        { query: 'q' },
        { tool: 't' },
        { description: 'd' },
        {},
      ].map(subjectOf),
    ).toEqual(['https://a', '*.ts', 'q', 't', 'd', '']);
  });
});

describe('the rule of a reopened session — plan 34, D-01', () => {
  it('grants a session rule in the name of who answered, kept with the session', () => {
    const registry = new PermissionRegistry();
    let id = 0;
    new GrantSessionRuleUseCase(
      registry,
      { next: () => `rule-${String((id += 1))}` },
      new FixedClock(NOW),
      TEST_PERMISSION_SETTINGS,
    ).execute({
      sessionId: SessionId.create(SESSION),
      userId: { value: 'auth|owner' } as never,
      pattern: 'file.write(notas.txt)',
      grantedFromRequestId: 'req-1',
    });

    expect(registry.rulesOf(SessionId.create(SESSION))).toEqual([
      expect.objectContaining({
        ruleContent: 'file.write(notas.txt)',
        scope: 'session',
        decision: 'allow',
        grantedVia: 'approval',
        grantedFromRequestId: 'req-1',
      }),
    ]);
  });
});

describe('the sessions of a run, parked and reopened — plan 34, B-24', () => {
  const OPENING = {
    userId: 'auth|owner',
    runId: 'run-1',
    item: null,
    depth: 1,
    workspace: '/srv/app',
    engine: null,
    model: null,
    effort: null,
    permissions: 'rules-then-human' as const,
    allow: [],
    outputSchema: null,
    resume: { engine: 'claude', id: 'conv-1' },
  };

  function adapter(start: () => Promise<unknown>) {
    const granted: unknown[] = [];
    const engines = {
      all: [
        { engine: { value: 'claude' }, capabilities: { resume: true } },
        { engine: { value: 'bare' }, capabilities: { resume: false } },
      ],
      default: { engine: { value: 'claude' }, capabilities: { resume: true } },
    } as unknown as EngineRegistry;
    const sessions = new SessionModuleWorkflowSessions(
      { execute: start } as unknown as StartSessionUseCase,
      {} as PromptSessionUseCase,
      {} as InterruptSessionUseCase,
      {} as CloseSessionUseCase,
      {} as SessionRegistry,
      engines,
      new RecordingLogger().logger,
      {
        execute: (command: unknown) => void granted.push(command),
      } as unknown as GrantSessionRuleUseCase,
    );
    return { sessions, granted };
  }

  it('says which engines reopen a conversation, and grants the rule of a reopened one', () => {
    const { sessions, granted } = adapter(() => Promise.resolve());

    expect(sessions.canResume(null)).toBe(true);
    expect(sessions.canResume('bare')).toBe(false);
    expect(sessions.canResume('other')).toBe(true);
    sessions.allowAgain(SESSION, 'auth|owner', 'file.write(notas.txt)', 'req-1');
    expect(granted).toEqual([
      expect.objectContaining({ pattern: 'file.write(notas.txt)', grantedFromRequestId: 'req-1' }),
    ]);
  });

  it('a conversation to reopen that is not there is gone; with nothing to reopen, the error as it is', async () => {
    const gone = () => Promise.reject(new SessionNotFoundError(SESSION));

    await expect(adapter(gone).sessions.open(OPENING)).rejects.toThrow(WorkflowSessionGoneError);
    await expect(adapter(gone).sessions.open({ ...OPENING, resume: null })).rejects.toThrow(
      SessionNotFoundError,
    );
  });
});

describe('what a run hears of its sessions’ questions — plan 34, B-24, B-25', () => {
  function heard(woke = true) {
    const calls: unknown[] = [];
    const executor = {
      wake: (runId: string, fact: WaitFact) => (
        calls.push(['wake', runId, fact.reference]),
        Promise.resolve(woke)
      ),
      answerParked: (runId: string, decisionId: string) => (
        calls.push(['kept', runId, decisionId]),
        Promise.resolve(true)
      ),
    } as unknown as WorkflowRunExecutor;
    const parking = {
      asked: (runId: string, sessionId: string) => (
        calls.push(['asked', runId, sessionId]),
        Promise.resolve()
      ),
      settled: (requestId: string) => void calls.push(['settled', requestId]),
    } as unknown as RunParking;
    const starters = new Map<string, unknown>([
      [SESSION, { kind: 'workflow', runId: 'run-1', item: null, depth: 1 }],
      ['01JDS0000000000000000000S2', { kind: 'human' }],
    ]);
    const registry = {
      find: (id: { value: string }) =>
        starters.has(id.value) ? { session: { startedBy: starters.get(id.value) } } : null,
    } as unknown as SessionRegistry;
    const listeners = new WorkflowRunListeners(
      executor,
      new RecordingLogger().logger,
      null,
      parking,
      registry,
    );
    return { listeners, calls };
  }

  it('holds a run’s question, ignores a person’s and a call no rule can name, and lets go when answered', async () => {
    const { listeners, calls } = heard();
    const event = (sessionId: string, overrides: Record<string, unknown> = {}) =>
      ({
        request: request({ sessionId: SessionId.create(sessionId), ...overrides }),
      }) as unknown as PermissionRequestedEvent;
    await listeners.onRequested(event(SESSION));
    await listeners.onRequested(event('01JDS0000000000000000000S2'));
    await listeners.onRequested(event('01JDS0000000000000000000S3'));
    await listeners.onRequested(event(SESSION, { tool: tool('web.fetch', {}) }));
    listeners.onResolved({ request: request({}) } as unknown as PermissionResolvedEvent);

    expect(calls).toEqual([
      ['asked', 'run-1', SESSION],
      ['settled', 'req-1'],
    ]);
  });

  it('keeps an answer for a batch parked while another runs', async () => {
    const { listeners, calls } = heard(false);
    const decision = (status: string) =>
      ({
        id: 'd-1',
        source: 'workflow',
        sourceRef: { runId: 'run-1' },
        status,
        answer: [],
        answeredBy: 'auth|owner',
        answeredFrom: 'web',
      }) as unknown as DecisionView;
    await listeners.onDecisionAnswered(decision('answered'));
    await listeners.onDecisionSuperseded(decision('superseded'));

    expect(calls).toEqual([
      ['wake', 'run-1', 'd-1'],
      ['kept', 'run-1', 'd-1'],
      ['wake', 'run-1', 'd-1'],
    ]);
  });
});
