import { EventEmitter2 } from '@nestjs/event-emitter';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  EmitterPermissionEvents,
  PERMISSION_RESOLVED,
} from '@adapter/outbound/permission/emitter-permission.events';
import { HubPermissionBroadcaster } from '@adapter/outbound/permission/hub-permission.broadcaster';
import {
  LogQuestionAnswered,
  RecordDecisionOnResolved,
  ReleaseAgentLoopOnResolved,
} from '@adapter/outbound/permission/permission-resolved.listeners';
import { RecordToolInvocationUseCase } from '@application/audit';
import type { PermissionResolvedEvent } from '@application/permission';
import type { AgentLoopRelease } from '@application/session';
import { normalizeQuestion } from '@adapter/outbound/engines/claude/question-input';
import { PermissionRequest } from '@domain/permission';
import type { AuditEntry } from '@domain/audit';
import { ConnectionRegistry } from '@infra/websocket/connection-registry';
import { EventBuffer } from '@infra/websocket/event-buffer';
import { FrameBuilder } from '@infra/websocket/frame-builder';
import { SessionHub } from '@infra/websocket/session-hub';
import {
  PERMISSION_NOW,
  PERMISSION_OWNER,
  PERMISSION_SESSION,
} from '../../../../support/builders/permission.builder';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { aRegistry } from '../../../../support/builders/session.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';
import { claudeTool } from '../../../../support/builders/tool.builder';

/** A settled request, ready to be published on the bus. */
function aResolvedEvent(
  decision: 'allow' | 'deny' = 'allow',
  address: string | null = null,
): PermissionResolvedEvent {
  const request = PermissionRequest.open({
    id: 'request-1',
    sessionId: PERMISSION_SESSION,
    userId: PERMISSION_OWNER,
    projectPath: null,
    toolUseId: 'toolu-1',
    toolName: 'Bash',
    input: { command: 'rm -rf build/' },
    tool: claudeTool('Bash', { command: 'rm -rf build/' }),
    riskHint: 'destructive',
    requestedAt: PERMISSION_NOW,
    expiresAt: PERMISSION_NOW,
  });

  request.resolve({
    decision,
    reason: decision === 'deny' ? 'not now' : null,
    scope: 'once',
    resolvedBy: PERMISSION_OWNER,
    resolvedFrom: 'web',
    ...(address === null ? {} : { resolvedFromAddress: address }),
    auto: false,
    at: PERMISSION_NOW,
  });

  return { request };
}

describe('HubPermissionBroadcaster', () => {
  let hub: SessionHub;
  let registry: ConnectionRegistry;
  let buffer: EventBuffer;
  let sent: string[];

  beforeEach(() => {
    registry = new ConnectionRegistry();
    buffer = new EventBuffer(10);
    hub = new SessionHub(
      registry,
      buffer,
      new FrameBuilder(new FixedClock(PERMISSION_NOW), new SequentialIds()),
      new RecordingLogger().logger,
    );

    sent = [];
    const connection = registry.register('c1', {
      send: (data) => sent.push(data),
      close: () => undefined,
    });
    connection.attached.add(PERMISSION_SESSION.value);
  });

  it('puts a question on the wire as a `request`, unnumbered', () => {
    new HubPermissionBroadcaster(hub).request(PERMISSION_SESSION, {
      type: 'permission.requested',
      payload: { requestId: 'request-1' },
    });

    const frame = JSON.parse(sent[0] ?? '{}') as Record<string, unknown>;
    expect(frame).toMatchObject({ kind: 'request', type: 'permission.requested' });
    expect(frame['seq']).toBeUndefined();
  });

  it('never keeps a question for replay', () => {
    // Replaying an answered question would put a dead card back on somebody's screen. What a
    // reconnecting client is owed comes from the registry, which knows what is still open.
    new HubPermissionBroadcaster(hub).request(PERMISSION_SESSION, {
      type: 'permission.requested',
      payload: { requestId: 'request-1' },
    });

    expect(buffer.since(PERMISSION_SESSION.value, 0).events).toEqual([]);
  });

  it('publishes a fact as an ordinary event, numbered and replayable', () => {
    new HubPermissionBroadcaster(hub).publish(PERMISSION_SESSION, {
      type: 'permission.resolved',
      payload: { requestId: 'request-1' },
    });

    expect(JSON.parse(sent[0] ?? '{}')).toMatchObject({ kind: 'event', seq: 1 });
    expect(buffer.since(PERMISSION_SESSION.value, 0).events).toHaveLength(1);
  });
});

describe('EmitterPermissionEvents', () => {
  it('publishes the resolution on the internal bus', () => {
    const emitter = new EventEmitter2();
    const seen: PermissionResolvedEvent[] = [];
    emitter.on(PERMISSION_RESOLVED, (event: PermissionResolvedEvent) => seen.push(event));

    new EmitterPermissionEvents(emitter, new RecordingLogger().logger).resolved(aResolvedEvent());

    expect(seen).toHaveLength(1);
  });

  it('never lets a failing consumer hold the agent loop', () => {
    // The most important consumer is the one that releases the loop. A listener that threw must
    // not be able to keep a session standing still.
    const emitter = new EventEmitter2();
    const log = new RecordingLogger();
    emitter.on(PERMISSION_RESOLVED, () => {
      throw new Error('a consumer blew up');
    });

    expect(() => {
      new EmitterPermissionEvents(emitter, log.logger).resolved(aResolvedEvent());
    }).not.toThrow();
    expect(log.lines.map((line) => line['msg'])).toContain(
      'a consumer of permission.resolved failed',
    );
  });
});

describe('the consumers of permission.resolved', () => {
  it('releases the agent loop through the port, knowing no engine — plan 28, S-101', () => {
    const released: string[] = [];
    const loop: AgentLoopRelease = {
      onResolved: (settled) => {
        released.push(settled.request.id);
      },
    };

    new ReleaseAgentLoopOnResolved(loop).handle(aResolvedEvent());

    expect(released).toEqual(['request-1']);
  });

  it('writes the decision to the trail, with who decided it — S-65', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle(aResolvedEvent('deny'));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({
      toolName: 'Bash',
      decision: 'denied',
      userId: PERMISSION_OWNER,
    });
  });

  it('attributes an automatic refusal to the owner of the session, not to nobody', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );
    const request = PermissionRequest.open({
      id: 'request-2',
      sessionId: PERMISSION_SESSION,
      userId: PERMISSION_OWNER,
      projectPath: null,
      toolUseId: null,
      toolName: 'Write',
      input: { file_path: '/srv/app/main.ts' },
      tool: claudeTool('Write', { file_path: '/srv/app/main.ts' }),
      riskHint: 'write',
      requestedAt: PERMISSION_NOW,
      expiresAt: PERMISSION_NOW,
    });
    request.resolve(PermissionRequest.expiry(PERMISSION_NOW));

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle({ request });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]).toMatchObject({ decision: 'denied', userId: PERMISSION_OWNER });
    // …and the verdict says nobody answered: the owner is who it was about, not who decided.
    expect(written[0]?.verdict).toEqual({
      requestId: 'request-2',
      auto: true,
      ruleId: null,
      scope: 'once',
      resolvedBy: null,
      resolvedFrom: null,
      resolvedByDeviceId: null,
    });
  });

  it('writes what was decided with the entry: the request, who, and from where — S-81', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle(aResolvedEvent());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]?.verdict).toEqual({
      requestId: 'request-1',
      auto: false,
      ruleId: null,
      scope: 'once',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: 'web',
      resolvedByDeviceId: null,
    });
  });

  // Plan 17, S-59: an answer from a phone names it, for that phone's history.
  it('writes which device answered, when a phone did — plan 17, S-59', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );
    const event = aResolvedEvent();
    const request = PermissionRequest.open({
      id: 'request-3',
      sessionId: PERMISSION_SESSION,
      userId: PERMISSION_OWNER,
      projectPath: null,
      toolUseId: 'toolu-3',
      toolName: 'Bash',
      input: { command: 'ls' },
      tool: claudeTool('Bash', { command: 'ls' }),
      riskHint: 'read',
      requestedAt: PERMISSION_NOW,
      expiresAt: PERMISSION_NOW,
    });
    request.resolve({
      decision: 'allow',
      reason: null,
      scope: 'once',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: 'mobile',
      resolvedByDeviceId: 'dev_1',
      auto: false,
      at: PERMISSION_NOW,
    });

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle({
      ...event,
      request,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]?.verdict).toMatchObject({
      resolvedFrom: 'mobile',
      resolvedByDeviceId: 'dev_1',
    });
  });

  it('writes the rule that answered, when a rule did — S-30, S-81', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );
    const request = PermissionRequest.open({
      id: 'request-4',
      sessionId: PERMISSION_SESSION,
      userId: PERMISSION_OWNER,
      projectPath: '/srv/app',
      toolUseId: 'toolu-4',
      toolName: 'Bash',
      input: { command: 'git status' },
      tool: claudeTool('Bash', { command: 'git status' }),
      riskHint: 'read',
      requestedAt: PERMISSION_NOW,
      expiresAt: PERMISSION_NOW,
    });
    request.resolve({
      decision: 'allow',
      reason: null,
      scope: 'project',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: null,
      auto: true,
      ruleId: 'rule-9',
      at: PERMISSION_NOW,
    });

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle({ request });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]).toMatchObject({ decision: 'allowed' });
    expect(written[0]?.verdict).toMatchObject({ auto: true, ruleId: 'rule-9', scope: 'project' });
  });

  it('says nothing about a request that is somehow not settled', () => {
    const record = new RecordToolInvocationUseCase(
      { append: () => Promise.reject(new Error('should not be called')) },
      new SequentialIds(),
    );
    const request = PermissionRequest.open({
      id: 'request-3',
      sessionId: PERMISSION_SESSION,
      userId: PERMISSION_OWNER,
      projectPath: null,
      toolUseId: null,
      toolName: 'Read',
      input: {},
      tool: claudeTool('Read'),
      riskHint: 'read',
      requestedAt: PERMISSION_NOW,
      expiresAt: PERMISSION_NOW,
    });

    expect(() => {
      new RecordDecisionOnResolved(
        record,
        new RecordingLogger().logger,
        aRegistry([]).registry,
      ).handle({ request });
    }).not.toThrow();
  });

  it('is loud when writing the decision itself throws, rather than answering an outcome', async () => {
    const log = new RecordingLogger();
    const throwing = {
      execute: () => Promise.reject(new Error('the use case blew up')),
    } as unknown as RecordToolInvocationUseCase;

    new RecordDecisionOnResolved(throwing, log.logger, aRegistry([]).registry).handle(
      aResolvedEvent(),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    const line = log.lines.find(
      (entry) => entry['msg'] === 'the permission decision could not be written to the trail',
    );
    expect(line?.['err']).toMatchObject({ message: 'the use case blew up' });
  });

  it('writes the address of who answered and where the session runs — plan 14, S-24, D-06', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );
    const answered = aResolvedEvent('allow', '198.51.100.7');

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle(answered);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]?.origin).toEqual({ deviceId: null, ip: '198.51.100.7' });
    // The session already gone: the line knows nothing of its folder, and says so.
    expect(written[0]?.link.workspacePath).toBeNull();
  });

  it('is loud when the trail refuses the decision', async () => {
    const log = new RecordingLogger();
    const record = new RecordToolInvocationUseCase(
      { append: () => Promise.reject(new Error('the database is gone')) },
      new SequentialIds(),
    );

    new RecordDecisionOnResolved(record, log.logger, aRegistry([]).registry).handle(
      aResolvedEvent(),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(log.lines.map((line) => line['msg'])).toContain(
      'the permission decision could not be written to the trail',
    );
  });
});

/** A question of Claude, settled with the answers given — or refused, with none. */
function anAnsweredQuestion(answered = true): PermissionResolvedEvent {
  const input = {
    questions: [
      {
        question: 'Which library?',
        header: 'Library',
        multiSelect: false,
        options: [
          { label: 'date-fns', description: '' },
          { label: 'luxon', description: '' },
        ],
      },
    ],
  };
  const request = PermissionRequest.open({
    id: 'request-q',
    sessionId: PERMISSION_SESSION,
    userId: PERMISSION_OWNER,
    projectPath: null,
    toolUseId: 'toolu-q',
    toolName: 'AskUserQuestion',
    input,
    tool: claudeTool('AskUserQuestion', input),
    interaction: normalizeQuestion(input),
    riskHint: 'read',
    requestedAt: PERMISSION_NOW,
    expiresAt: PERMISSION_NOW,
  });

  request.resolve({
    decision: answered ? 'allow' : 'deny',
    reason: answered ? null : 'not now',
    scope: 'once',
    resolvedBy: PERMISSION_OWNER,
    resolvedFrom: 'mobile',
    auto: false,
    ...(answered
      ? { answers: [{ questionId: 'q1', selected: [], other: `${'x'.repeat(250)} private` }] }
      : {}),
    at: PERMISSION_NOW,
  });

  return { request };
}

describe('a question of Claude, once answered — plan 24, B-08', () => {
  it('writes what was answered on the decision of the trail — S-36', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle(anAnsweredQuestion());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]?.decision).toBe('allowed');
    expect(written[0]?.input.value).toMatchObject({
      questions: [{ question: 'Which library?' }],
      answers: [{ questionId: 'q1', selected: [], other: `${'x'.repeat(250)} private` }],
    });
  });

  it('writes a refused question with its input as it came', async () => {
    const written: AuditEntry[] = [];
    const record = new RecordToolInvocationUseCase(
      { append: (entry) => (written.push(entry), Promise.resolve(written.length)) },
      new SequentialIds(),
    );

    new RecordDecisionOnResolved(
      record,
      new RecordingLogger().logger,
      aRegistry([]).registry,
    ).handle(anAnsweredQuestion(false));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(written[0]?.input.value).not.toHaveProperty('answers');
  });

  it('says at info that it was answered and how, never what; and what, cut, at debug — S-37', () => {
    const log = new RecordingLogger();

    new LogQuestionAnswered(log.logger).handle(anAnsweredQuestion());

    const [info, debug] = log.withOp('permission.question.answered');
    expect(info).toMatchObject({
      level: 'info',
      requestId: 'request-q',
      questions: 1,
      withOther: true,
    });
    expect(JSON.stringify(info)).not.toContain('private');
    expect(debug).toMatchObject({
      level: 'debug',
      answers: [{ questionId: 'q1', selected: [], other: 'x'.repeat(200) }],
    });
  });

  it('says nothing of a refusal, nor of a request that is not a question', () => {
    const log = new RecordingLogger();

    new LogQuestionAnswered(log.logger).handle(anAnsweredQuestion(false));
    new LogQuestionAnswered(log.logger).handle(aResolvedEvent());

    expect(log.withOp('permission.question.answered')).toEqual([]);
  });
});
