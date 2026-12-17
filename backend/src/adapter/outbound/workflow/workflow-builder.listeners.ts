import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { EventEmitter2 } from '@nestjs/event-emitter';

import { SESSION_CLOSED_FACT, SESSION_TURN_COMPLETED_FACT } from '@application/shared';
import type { SessionFact } from '@application/shared';
import { WorkflowBuilder } from '@application/workflow';
import type {
  BuilderNote,
  BuilderObserver,
  Conversation,
  ConversationState,
} from '@application/workflow';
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

/** A conversation with the assistant moved, on the bus — what its watches hear (plan 39, B-07). */
export const WORKFLOW_BUILDER_CHANGED = 'workflow.builderChanged';

/** What `workflow.builderChanged` carries: the conversation as it is now. */
export interface WorkflowBuilderChangedEvent {
  readonly conversation: Conversation;
}

/** What each note says in the log (plan 41). */
const NOTES: Readonly<Record<BuilderNote['what'], string>> = {
  proposalDropped: 'the assistant proposed a text nobody asked for, and it was left out',
  focusMissing: 'the text does not have the step the request is about',
  findingsCut: 'a review found more than a turn keeps',
  attachmentRead: 'a file of the folder goes with a request to the assistant',
  descriptionUnreadable: 'the text does not read, and its description was not proposed',
};

/**
 * Each move of a conversation, as a log line — the state and the round, never a text (S-52) — and,
 * on the bus, for the watches of the editor (plan 39, B-07). A listener that throws is logged and
 * never reaches the conversation.
 */
export class LoggingBuilderObserver implements BuilderObserver {
  constructor(
    private readonly logger: Logger,
    private readonly emitter: Pick<EventEmitter2, 'emit'> | null = null,
  ) {}

  changed(conversation: Conversation, from: ConversationState): void {
    this.logger.debug(
      {
        op: 'workflow.builder',
        layer: 'application',
        conversation: conversation.id,
        sessionId: conversation.sessionId,
        purpose: conversation.purpose,
        // Of a diagnosis, the run — never what its error says (plan 41, S-34).
        ...(conversation.failure === null ? {} : { runId: conversation.failure.runId }),
        from,
        state: conversation.state,
        round: conversation.round,
        turns: conversation.turns.length,
      },
      'a conversation with the workflow assistant moved',
    );
    try {
      this.emitter?.emit(WORKFLOW_BUILDER_CHANGED, { conversation });
    } catch (error) {
      this.logger.error(
        { op: 'workflow.builder', layer: 'adapter', conversation: conversation.id, err: error },
        'a watch of the workflow assistant could not take a move',
      );
    }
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

  noted(conversation: Conversation, note: BuilderNote): void {
    this.logger.debug(
      {
        op: 'workflow.builder',
        layer: 'application',
        conversation: conversation.id,
        note: note.what,
        ...note.fields,
      },
      NOTES[note.what],
    );
  }
}
