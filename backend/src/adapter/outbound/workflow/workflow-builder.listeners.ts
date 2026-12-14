import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { SESSION_CLOSED_FACT, SESSION_TURN_COMPLETED_FACT } from '@application/shared';
import type { SessionFact } from '@application/shared';
import { WorkflowBuilder } from '@application/workflow';
import type { BuilderObserver, Conversation, ConversationState } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The facts of the assistant's sessions, heard by its conversations (plan 38, B-09, B-11): the end of
 * a turn — an answer, a correction, a failure — and the end of the session. Only the sessions of
 * origin `builder`; a failure here is logged and never reaches whoever published.
 */
@Injectable()
export class WorkflowBuilderListeners {
  constructor(
    @Inject(WorkflowBuilder) private readonly builder: WorkflowBuilder,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(SESSION_TURN_COMPLETED_FACT)
  async onTurnCompleted(fact: SessionFact): Promise<void> {
    if (fact.name !== SESSION_TURN_COMPLETED_FACT || fact.session.origin !== 'builder') {
      return;
    }
    await this.guarded(fact, () =>
      this.builder.turnEnded({
        sessionId: fact.session.id,
        outcome: fact.turn.outcome,
        structured: fact.turn.structured,
        outputInvalid: fact.turn.outputInvalid,
      }),
    );
  }

  @OnEvent(SESSION_CLOSED_FACT)
  async onClosed(fact: SessionFact): Promise<void> {
    if (fact.name !== SESSION_CLOSED_FACT || fact.session.origin !== 'builder') {
      return;
    }
    await this.guarded(fact, () => this.builder.sessionEnded(fact.session.id, fact.reason));
  }

  private async guarded(fact: SessionFact, hear: () => Promise<void>): Promise<void> {
    try {
      await hear();
    } catch (error) {
      this.logger.error(
        {
          op: 'workflow.builder',
          layer: 'adapter',
          fact: fact.name,
          sessionId: fact.session.id,
          err: error,
        },
        'the workflow assistant could not take a fact of its session',
      );
    }
  }
}

/** Each move of a conversation, as a log line — the state and the round, never a text (S-52). */
export class LoggingBuilderObserver implements BuilderObserver {
  constructor(private readonly logger: Logger) {}

  changed(conversation: Conversation, from: ConversationState): void {
    this.logger.debug(
      {
        op: 'workflow.builder',
        layer: 'application',
        conversation: conversation.id,
        sessionId: conversation.sessionId,
        from,
        state: conversation.state,
        round: conversation.round,
        turns: conversation.turns.length,
      },
      'a conversation with the workflow assistant moved',
    );
  }

  ignored(conversation: Conversation, gesture: 'interrupt' | 'close', error: unknown): void {
    this.logger.debug(
      {
        op: 'workflow.builder',
        layer: 'application',
        conversation: conversation.id,
        gesture,
        err: error,
      },
      'the session of a conversation was gone already',
    );
  }
}
