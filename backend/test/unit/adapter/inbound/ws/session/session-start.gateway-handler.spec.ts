import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import { SessionStartHandler } from '@adapter/inbound/ws/session/session-start.gateway-handler';
import type { StartSessionUseCase, StartedSession } from '@application/session';
import type { StartSessionCommand } from '@application/session';
import type { EventDraft } from '@infra/websocket/session-hub';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { UserId } from '@domain/auth';
import { Session, SessionId } from '@domain/session';
import { WorkspacePath } from '@domain/workspace';
import {
  aConversation,
  aSession,
  CONVERSATION_ID,
  SESSION_ID,
  ALL_CAPABILITIES,
} from '../../../../../support/builders/session.builder';
import { aWsContext } from '../../../../../support/builders/ws-context.builder';

const SOURCE = '0f0e0d0c-0b0a-4908-8706-050403020100';

function frame(payload: unknown): Envelope {
  return {
    v: 1,
    id: 'cmd-1',
    kind: 'command',
    type: 'session.start',
    ts: '2026-09-18T12:00:00.000Z',
    traceId: 'trace-1',
    payload: payload as Readonly<Record<string, unknown>>,
  };
}

/** A use case that answers what the test says, and remembers what it was asked. */
function answering(started: StartedSession): {
  useCase: StartSessionUseCase;
  commands: StartSessionCommand[];
} {
  const commands: StartSessionCommand[] = [];
  const useCase = {
    execute: (command: StartSessionCommand) => {
      commands.push(command);
      return Promise.resolve(started);
    },
  } as unknown as StartSessionUseCase;

  return { useCase, commands };
}

/** What a session opened with when nobody configured anything (plan 13, B-15). */
const NOTHING_APPLIED = { effort: null, outputStyle: null, defaultsFrom: 'installation' } as const;

describe('SessionStartHandler', () => {
  const run = async (
    started: StartedSession,
    payload: unknown = { workspacePath: '/srv/projects/app' },
    installId: string | null = null,
  ): Promise<{
    ack: { type: string; payload: Readonly<Record<string, unknown>> };
    published: { sessionId: string; event: EventDraft }[];
    attached: string[];
    commands: StartSessionCommand[];
  }> => {
    const { useCase, commands } = answering(started);
    const attached: string[] = [];
    const published: { sessionId: string; event: EventDraft }[] = [];
    const context = aWsContext({
      frame: frame(payload),
      installId,
      attached,
      replay: () => ({ events: [], oldestAvailableSeq: 4, gap: false }),
      publish: (sessionId, event) => published.push({ sessionId, event }),
    });

    const outcome = await new SessionStartHandler(useCase).handle(context);
    outcome.publish();

    return { ack: outcome.ack, published, attached, commands };
  };

  it('accepts, attaches the caller, and announces the new session with its conversation', async () => {
    const result = await run({
      session: aSession(),
      conversation: aConversation(),
      capabilities: ALL_CAPABILITIES,
      joined: false,
      applied: NOTHING_APPLIED,
    });

    expect(result.ack).toEqual({ type: 'command.accepted', payload: { command: 'session.start' } });
    expect(result.attached).toEqual([SESSION_ID]);
    expect(result.published).toEqual([
      {
        sessionId: SESSION_ID,
        event: {
          type: 'session.started',
          payload: {
            sessionId: SESSION_ID,
            workspacePath: '/srv/projects/app',
            model: 'claude-sonnet-5',
            permissionMode: 'ask',
            conversation: { engine: 'claude', id: CONVERSATION_ID },
            engine: 'claude',
            capabilities: ALL_CAPABILITIES,
            defaultsFrom: 'installation',
            origin: 'human',
            workflowRunId: null,
            item: null,
          },
          correlationId: 'cmd-1',
          traceId: 'trace-1',
        },
      },
    ]);
  });

  it('says a run of a workflow opened it, with the run and the batch — plan 32, S-72', async () => {
    const session = Session.open({
      id: SessionId.create(SESSION_ID),
      ownerId: UserId.create('auth|owner'),
      workspace: WorkspacePath.create('/srv/projects/app'),
      model: 'claude-sonnet-5',
      permissionMode: 'ask',
      openedAt: new Date('2026-12-07T10:00:00.000Z'),
      openedFrom: 'web',
      startedBy: { kind: 'workflow', runId: 'run-1', item: 2, depth: 1 },
    });
    const result = await run({
      session,
      conversation: aConversation(),
      capabilities: ALL_CAPABILITIES,
      joined: false,
      applied: NOTHING_APPLIED,
    });

    expect(result.published[0]?.event.payload).toMatchObject({
      origin: 'workflow',
      workflowRunId: 'run-1',
      item: 2,
    });
  });

  it('says where the model came from, and what the defaults gave beyond it — plan 13, S-51', async () => {
    const result = await run({
      session: aSession(),
      conversation: aConversation(),
      capabilities: ALL_CAPABILITIES,
      joined: false,
      applied: { effort: 'high', outputStyle: 'Explanatory', defaultsFrom: 'folder' },
    });

    expect(result.published[0]?.event.payload).toMatchObject({
      defaultsFrom: 'folder',
      effort: 'high',
      outputStyle: 'Explanatory',
    });
  });

  it('says what a resumed session continues — B-11', async () => {
    const result = await run({
      session: aSession(),
      conversation: aConversation(CONVERSATION_ID, SOURCE),
      capabilities: ALL_CAPABILITIES,
      joined: false,
      applied: NOTHING_APPLIED,
    });

    expect(result.published[0]?.event.payload).toMatchObject({
      conversation: { engine: 'claude', id: CONVERSATION_ID },
      resumedFrom: { engine: 'claude', id: SOURCE },
    });
  });

  it('answers a resume of what is live as an attach, and announces nothing — S-24', async () => {
    const result = await run(
      {
        session: aSession(),
        conversation: aConversation(CONVERSATION_ID, SOURCE),
        capabilities: ALL_CAPABILITIES,
        joined: true,
        applied: NOTHING_APPLIED,
      },
      { workspacePath: '/srv/projects/app', resumeFrom: { engine: 'claude', id: SOURCE } },
    );

    expect(result.ack).toEqual({
      type: 'session.attached',
      payload: {
        sessionId: SESSION_ID,
        replayed: 0,
        oldestAvailableSeq: 4,
        gap: false,
        conversation: { engine: 'claude', id: CONVERSATION_ID },
        resumedFrom: { engine: 'claude', id: SOURCE },
      },
    });
    expect(result.attached).toEqual([SESSION_ID]);
    expect(result.published).toEqual([]);
  });

  it('hands the use case what the client asked, and `null` for what it did not', async () => {
    const result = await run(
      {
        session: aSession(),
        conversation: aConversation(),
        capabilities: ALL_CAPABILITIES,
        joined: false,
        applied: NOTHING_APPLIED,
      },
      {
        workspacePath: '/srv/projects/app',
        model: 'claude-opus-5',
        engine: 'claude',
        resumeFrom: { engine: 'claude', id: SOURCE },
      },
    );

    expect(result.commands[0]).toMatchObject({
      workspacePath: '/srv/projects/app',
      model: 'claude-opus-5',
      permissionMode: null,
      engine: 'claude',
      resumeFrom: { engine: 'claude', id: SOURCE },
    });
  });

  it('says which client opened the session: a browser, or the app — plan 08, B-07', async () => {
    const started = {
      session: aSession(),
      conversation: aConversation(),
      capabilities: ALL_CAPABILITIES,
      joined: false,
      applied: NOTHING_APPLIED,
    };

    expect((await run(started)).commands[0]?.openedFrom).toBe('web');
    expect(
      (await run(started, { workspacePath: '/srv/projects/app' }, 'install-1')).commands[0]
        ?.openedFrom,
    ).toBe('mobile');
  });

  it.each([
    ['no workspace', {}],
    [
      'an empty resume id',
      { workspacePath: '/srv/projects/app', resumeFrom: { engine: 'claude', id: '' } },
    ],
    [
      'a resume without its engine',
      { workspacePath: '/srv/projects/app', resumeFrom: { id: 'abc' } },
    ],
    ['a fork point without a resume', { workspacePath: '/srv/projects/app', forkAt: 'm1' }],
    ['an unknown permission mode', { workspacePath: '/srv/projects/app', permissionMode: 'yolo' }],
  ])('refuses a frame with %s', async (_case, payload) => {
    await expect(
      run(
        {
          session: aSession(),
          conversation: aConversation(),
          capabilities: ALL_CAPABILITIES,
          joined: false,
          applied: NOTHING_APPLIED,
        },
        payload,
      ),
    ).rejects.toThrow(InputValidationError);
  });
});
