import { describe, expect, it } from 'vitest';

import {
  LoggingBuilderObserver,
  WORKFLOW_BUILDER_CHANGED,
  WorkflowBuilderListeners,
} from '@adapter/outbound/workflow/workflow-builder.listeners';
import type { SessionFact, SessionFactSubject } from '@application/shared';
import type { BuilderFailure, WorkflowBuilder } from '@application/workflow';
import {
  aBuilderConversation,
  aBuilderTurn,
} from '../../../../support/builders/builder-conversation.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const subject = (origin: SessionFactSubject['origin']): SessionFactSubject => ({
  id: 's1',
  userId: 'auth|owner',
  workspace: '/srv/app',
  engine: 'stub',
  conversation: null,
  origin,
  workflowRunId: null,
  item: null,
  depth: 0,
});

const turn = (origin: SessionFactSubject['origin']): SessionFact =>
  ({
    name: 'session.turnCompleted',
    eventId: 'e1',
    at: new Date(),
    session: subject(origin),
    turn: {
      turnId: 't',
      outcome: 'completed',
      costUsd: null,
      durationMs: 1,
      structured: { reply: 'r', yaml: null },
      outputInvalid: false,
    },
    lastMessage: 'secret text',
  }) as SessionFact;

const closed = (origin: SessionFactSubject['origin']): SessionFact =>
  ({
    name: 'session.closed',
    eventId: 'e2',
    at: new Date(),
    session: subject(origin),
    reason: 'idleTimeout',
  }) as SessionFact;

function listeners(fail = false) {
  const heard: unknown[] = [];
  const log = new RecordingLogger();
  const builder = {
    turnEnded: (end: unknown) =>
      fail ? Promise.reject(new Error('boom')) : Promise.resolve(void heard.push(['turn', end])),
    sessionEnded: (id: string, reason: string) =>
      Promise.resolve(void heard.push(['closed', id, reason])),
  } as unknown as WorkflowBuilder;
  return { bus: new WorkflowBuilderListeners(builder, log.logger), heard, log };
}

describe('the facts of the assistant’s sessions — plan 38, B-09, B-11', () => {
  it('hands the end of a turn and of a session of origin builder to the conversations', async () => {
    const { bus, heard } = listeners();

    await bus.onTurnCompleted(turn('builder'));
    await bus.onClosed(closed('builder'));

    expect(heard).toEqual([
      [
        'turn',
        {
          sessionId: 's1',
          outcome: 'completed',
          structured: { reply: 'r', yaml: null },
          outputInvalid: false,
        },
      ],
      ['closed', 's1', 'idleTimeout'],
    ]);
  });

  it('leaves the facts of every other session, and of another name, alone', async () => {
    const { bus, heard } = listeners();

    await bus.onTurnCompleted(turn('human'));
    await bus.onTurnCompleted(closed('builder'));
    await bus.onClosed(closed('workflow'));
    await bus.onClosed(turn('builder'));

    expect(heard).toEqual([]);
  });

  it('logs a failure without the text, and never throws at whoever published', async () => {
    const { bus, log } = listeners(true);

    await expect(bus.onTurnCompleted(turn('builder'))).resolves.toBeUndefined();
    expect(log.withOp('workflow.builder')[0]?.msg).toBe(
      'the workflow assistant could not take a fact of its session',
    );
    expect(JSON.stringify(log.lines)).not.toContain('secret text');
  });
});

describe('the moves of a conversation, in the log — plan 38, S-52', () => {
  it('says the state, the round and a gesture that found the session gone, never a text', () => {
    const log = new RecordingLogger();
    const observer = new LoggingBuilderObserver(log.logger);
    const conversation = aBuilderConversation({
      state: 'fixing',
      round: 2,
      turns: [aBuilderTurn({ prompt: 'secret request' })],
    });

    observer.changed(conversation, 'thinking');
    observer.ignored(conversation, 'close', new Error('gone'));

    expect(log.withOp('workflow.builder')).toEqual([
      expect.objectContaining({ from: 'thinking', state: 'fixing', round: 2, turns: 1 }),
      expect.objectContaining({ gesture: 'close' }),
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('secret request');
  });
});

describe('the moves of a conversation, on the bus — plan 39, B-07', () => {
  const conversation = aBuilderConversation();

  it('puts each move on the bus, for the watches of the editor', () => {
    const emitted: [string, unknown][] = [];
    const observer = new LoggingBuilderObserver(new RecordingLogger().logger, {
      emit: (event: string, payload: unknown) => {
        emitted.push([event, payload]);
        return true;
      },
    });

    observer.changed(conversation, 'fixing');

    expect(emitted).toEqual([[WORKFLOW_BUILDER_CHANGED, { conversation }]]);
  });

  it('logs a listener that throws, and the move goes on', () => {
    const log = new RecordingLogger();
    const observer = new LoggingBuilderObserver(log.logger, {
      emit: () => {
        throw new Error('a watch broke');
      },
    });

    expect(() => {
      observer.changed(conversation, 'fixing');
    }).not.toThrow();
    expect(log.withOp('workflow.builder').at(-1)?.msg).toBe(
      'a watch of the workflow assistant could not take a move',
    );
  });
});

describe('what is decided of a conversation without saying it, in the log — plan 41, F1', () => {
  it('says the path and the size of a file, never what is in it — 41 · S-20', () => {
    const log = new RecordingLogger();
    new LoggingBuilderObserver(log.logger).noted(aBuilderConversation(), {
      what: 'attachmentRead',
      fields: { path: 'docs/plan.md', bytes: 12 },
    });

    expect(log.withOp('workflow.builder')).toEqual([
      expect.objectContaining({
        note: 'attachmentRead',
        path: 'docs/plan.md',
        bytes: 12,
        msg: 'a file of the folder goes with a request to the assistant',
      }),
    ]);
  });

  it('names the run a diagnosis opens on, never its error — 41 · S-34', () => {
    const log = new RecordingLogger();
    const failure = { runId: 'r1', error: { details: 'a secret error' } } as BuilderFailure;
    new LoggingBuilderObserver(log.logger).changed(
      aBuilderConversation({ purpose: 'diagnose', failure }),
      'idle',
    );

    expect(log.withOp('workflow.builder')).toEqual([
      expect.objectContaining({ purpose: 'diagnose', runId: 'r1' }),
    ]);
    expect(JSON.stringify(log.lines)).not.toContain('a secret error');
  });
});
