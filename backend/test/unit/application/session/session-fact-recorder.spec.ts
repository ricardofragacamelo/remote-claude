import { describe, expect, it } from 'vitest';

import { SessionFactRecorder } from '@application/session';
import type { SessionFactDraft } from '@application/shared';
import { aConversation, aSession } from '../../../support/builders/session.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';

const AT = new Date('2026-12-07T10:00:00.000Z');

function recorder() {
  const published: SessionFactDraft[] = [];
  return {
    published,
    recorder: new SessionFactRecorder(
      { publish: (fact) => published.push(fact) },
      new FixedClock(AT),
    ),
  };
}

const text = (value: string) => ({ type: 'text', text: value });

describe('the facts of a session — plan 32, B-15', () => {
  it('says the session started, with where, on what, for whom and who opened it — S-67', () => {
    const { published, recorder: facts } = recorder();
    facts.started(
      aSession({ startedBy: { kind: 'workflow', runId: 'run-1', item: 2, depth: 1 } }),
      aConversation(),
    );

    expect(published).toEqual([
      {
        name: 'session.started',
        at: AT,
        session: {
          id: expect.any(String),
          userId: 'auth|owner',
          workspace: '/srv/projects/app',
          engine: 'claude',
          conversation: { engine: 'claude', id: aConversation().ref.id },
          origin: 'workflow',
          workflowRunId: 'run-1',
          item: 2,
          depth: 1,
        },
      },
    ]);
  });

  it('says a turn ended, with its cost and the last thing the agent said — S-67', () => {
    const { published, recorder: facts } = recorder();
    const session = aSession();
    facts.started(session, aConversation());
    facts.observed(session, {
      type: 'message.completed',
      payload: { messageId: 'm1', role: 'assistant', content: [text('primeiro')] },
    });
    facts.observed(session, {
      type: 'message.completed',
      payload: {
        messageId: 'm2',
        role: 'assistant',
        parentToolUseId: 't',
        content: [text('de um subagente')],
      },
    });
    facts.observed(session, {
      type: 'message.completed',
      payload: { messageId: 'm3', role: 'user', content: [text('do humano')] },
    });
    facts.observed(session, {
      type: 'message.completed',
      payload: {
        messageId: 'm4',
        role: 'assistant',
        content: [text('implementação'), { type: 'thinking', thinking: 'x' }, text('concluída')],
      },
    });
    facts.observed(session, {
      type: 'turn.completed',
      payload: {
        turnId: 'turn-1',
        outcome: 'completed',
        usage: { inputTokens: 1, outputTokens: 1 },
        costUsd: '0.12',
        durationMs: 900,
      },
    } as never);

    expect(published.at(-1)).toMatchObject({
      name: 'session.turnCompleted',
      session: { origin: 'human', depth: 0, workflowRunId: null },
      turn: {
        turnId: 'turn-1',
        outcome: 'completed',
        costUsd: '0.12',
        durationMs: 900,
        structured: null,
      },
      lastMessage: 'implementação\nconcluída',
    });
    facts.observed(session, {
      type: 'turn.completed',
      payload: { turnId: 'turn-2', outcome: 'failed', usage: {}, durationMs: 1 },
    } as never);
    expect(published.at(-1)).toMatchObject({ turn: { costUsd: null }, lastMessage: null });
  });

  it('says a tool call ended, with the canonical kind its start said and how it ended — S-70', () => {
    const { published, recorder: facts } = recorder();
    const session = aSession();
    facts.started(session, aConversation());
    facts.observed(session, {
      type: 'tool.started',
      payload: { toolUseId: 't1', kind: 'shell' },
    } as never);
    facts.observed(session, {
      type: 'tool.completed',
      payload: { toolUseId: 't1', status: 'failed' },
    } as never);
    facts.observed(session, {
      type: 'tool.completed',
      payload: { toolUseId: 't9', status: 'succeeded' },
    } as never);

    expect(published.slice(1)).toMatchObject([
      { name: 'tool.completed', tool: { toolUseId: 't1', kind: 'shell', status: 'failed' } },
      { name: 'tool.completed', tool: { toolUseId: 't9', kind: null, status: 'succeeded' } },
    ]);
  });

  it('says the session closed, once, and forgets what it kept of it', () => {
    const { published, recorder: facts } = recorder();
    const session = aSession();
    facts.started(session, aConversation());
    facts.observed(session, {
      type: 'tool.started',
      payload: { toolUseId: 't1', kind: 'shell' },
    } as never);
    facts.closed(session, 'closedByUser');
    facts.closed(session, 'closedByUser');
    facts.observed(session, {
      type: 'turn.completed',
      payload: { turnId: 't', outcome: 'completed', usage: {}, durationMs: 1 },
    } as never);

    expect(published.map((fact) => fact.name)).toEqual(['session.started', 'session.closed']);
    expect(published[1]).toMatchObject({ reason: 'closedByUser' });
  });

  it('says nothing of a session it never saw start, nor of an event that is no fact', () => {
    const { published, recorder: facts } = recorder();
    const session = aSession();
    facts.observed(session, {
      type: 'message.delta',
      payload: { messageId: 'm', delta: 'x' },
    } as never);
    facts.started(session, aConversation());
    facts.observed(session, {
      type: 'message.delta',
      payload: { messageId: 'm', delta: 'x' },
    } as never);

    expect(published.map((fact) => fact.name)).toEqual(['session.started']);
  });
});

describe('the structured output of a turn — plan 32, B-25, D-25', () => {
  const usage = (turnId: string, extra: Record<string, unknown>) =>
    ({
      turnId,
      durationMs: 1,
      durationApiMs: null,
      numTurns: null,
      outcome: 'completed',
      cost: null,
      costBasis: 'exact',
      models: [],
      baseline: null,
      ...extra,
    }) as never;
  const completed = (turnId: string) =>
    ({
      type: 'turn.completed',
      payload: { turnId, outcome: 'completed', usage: {}, durationMs: 1 },
    }) as never;

  it('says what the turn gave back against the schema, on the fact of that turn only — S-124', () => {
    const { published, recorder: facts } = recorder();
    const session = aSession();
    facts.started(session, aConversation());

    facts.turnUsed(session, usage('turn-1', { structured: { verdict: 'ok' } }));
    facts.observed(session, completed('turn-1'));
    expect(published.at(-1)).toMatchObject({
      turn: { structured: { verdict: 'ok' }, outputInvalid: false },
    });

    facts.turnUsed(session, usage('turn-old', { structured: { verdict: 'stale' } }));
    facts.observed(session, completed('turn-2'));
    expect(published.at(-1)).toMatchObject({ turn: { structured: null, outputInvalid: false } });

    facts.turnUsed(session, usage('turn-3', { outputInvalid: true }));
    facts.observed(session, completed('turn-3'));
    expect(published.at(-1)).toMatchObject({ turn: { structured: null, outputInvalid: true } });
  });

  it('keeps nothing of a session it never saw start, nor after it closed', () => {
    const { published, recorder: facts } = recorder();
    const session = aSession();
    facts.turnUsed(session, usage('turn-1', { structured: { a: 1 } }));
    facts.started(session, aConversation());
    facts.observed(session, completed('turn-1'));
    expect(published.at(-1)).toMatchObject({ turn: { structured: null } });

    facts.turnUsed(session, usage('turn-2', { structured: { a: 2 } }));
    facts.closed(session, 'completed');
    facts.started(session, aConversation());
    facts.observed(session, completed('turn-2'));
    expect(published.at(-1)).toMatchObject({ turn: { structured: null } });
  });
});
