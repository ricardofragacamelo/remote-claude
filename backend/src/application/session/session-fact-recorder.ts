import type { SessionFactSubject } from '@application/shared';
import type { Clock } from '@domain/shared';
import { depthOf } from '@domain/session';
import type { Session, SessionCloseReason } from '@domain/session';
import type { EngineTurnUsage, SessionConversation, SessionEvent } from './ports/agent-engine.port';
import type { SessionFacts } from './ports/session-facts.port';

/** The text blocks of a message, joined — what an agent said, without its thinking. */
function textOf(content: readonly { readonly type: string; readonly text?: string }[]): string {
  return content
    .filter((block) => block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('\n');
}

/** The session a fact is about, from the live session and its conversation. */
export function factSubjectOf(
  session: Session,
  conversation: SessionConversation,
): SessionFactSubject {
  const starter = session.startedBy;
  return {
    id: session.id.value,
    userId: session.ownerId.value,
    workspace: session.workspace.value,
    engine: conversation.ref.engine.value,
    conversation: { engine: conversation.ref.engine.value, id: conversation.ref.id },
    origin: starter.kind,
    workflowRunId: starter.kind === 'workflow' ? starter.runId : null,
    item: starter.kind === 'workflow' ? starter.item : null,
    depth: depthOf(starter),
  };
}

/**
 * Turns what a live session does into its facts (plan 32, B-15): that it started, that a turn
 * ended — with the text the agent ended it with —, that a tool call ended — with the kind its start
 * said —, that it closed. Keeps, per session, only what it needs to say that: the subject, the last
 * message, the kinds of the calls in flight.
 */
export class SessionFactRecorder {
  private readonly subjects = new Map<string, SessionFactSubject>();
  private readonly lastMessages = new Map<string, string>();
  private readonly kinds = new Map<string, string>();
  private readonly outputs = new Map<
    string,
    Pick<EngineTurnUsage, 'turnId' | 'structured' | 'outputInvalid'>
  >();

  constructor(
    private readonly facts: SessionFacts,
    private readonly clock: Clock,
  ) {}

  started(session: Session, conversation: SessionConversation): void {
    const subject = factSubjectOf(session, conversation);
    this.subjects.set(session.id.value, subject);
    this.facts.publish({ name: 'session.started', at: this.clock.now(), session: subject });
  }

  observed(session: Session, event: SessionEvent): void {
    const subject = this.subjects.get(session.id.value);
    if (subject === undefined) {
      return;
    }
    switch (event.type) {
      case 'message.completed':
        if (event.payload.role === 'assistant' && event.payload.parentToolUseId === undefined) {
          this.lastMessages.set(session.id.value, textOf(event.payload.content));
        }
        return;
      case 'tool.started':
        this.kinds.set(`${session.id.value}:${event.payload.toolUseId}`, event.payload.kind);
        return;
      case 'tool.completed':
        this.toolCompleted(subject, event.payload);
        return;
      case 'turn.completed':
        this.turnCompleted(subject, event.payload);
        return;
      default:
    }
  }

  /**
   * What a turn gave back against the session's schema (plan 32, D-25) — handed over before the
   * `turn.completed` of the same turn, and said in its fact.
   */
  turnUsed(session: Session, usage: EngineTurnUsage): void {
    if (this.subjects.has(session.id.value)) {
      this.outputs.set(session.id.value, usage);
    }
  }

  closed(session: Session, reason: SessionCloseReason): void {
    const subject = this.subjects.get(session.id.value);
    this.forget(session.id.value);
    if (subject !== undefined) {
      this.facts.publish({
        name: 'session.closed',
        at: this.clock.now(),
        session: subject,
        reason,
      });
    }
  }

  private toolCompleted(
    subject: SessionFactSubject,
    payload: Extract<SessionEvent, { type: 'tool.completed' }>['payload'],
  ): void {
    const key = `${subject.id}:${payload.toolUseId}`;
    const kind = this.kinds.get(key) ?? null;
    this.kinds.delete(key);
    this.facts.publish({
      name: 'tool.completed',
      at: this.clock.now(),
      session: subject,
      tool: { toolUseId: payload.toolUseId, kind, status: payload.status },
    });
  }

  private turnCompleted(
    subject: SessionFactSubject,
    payload: Extract<SessionEvent, { type: 'turn.completed' }>['payload'],
  ): void {
    const lastMessage = this.lastMessages.get(subject.id) ?? null;
    this.lastMessages.delete(subject.id);
    const output = this.outputs.get(subject.id);
    this.outputs.delete(subject.id);
    const ofThisTurn = output?.turnId === payload.turnId ? output : undefined;
    this.facts.publish({
      name: 'session.turnCompleted',
      at: this.clock.now(),
      session: subject,
      turn: {
        turnId: payload.turnId,
        outcome: payload.outcome,
        costUsd: payload.costUsd ?? null,
        durationMs: payload.durationMs,
        structured: ofThisTurn?.structured ?? null,
        outputInvalid: ofThisTurn?.outputInvalid ?? false,
      },
      lastMessage,
    });
  }

  private forget(sessionId: string): void {
    this.subjects.delete(sessionId);
    this.lastMessages.delete(sessionId);
    this.outputs.delete(sessionId);
    for (const key of [...this.kinds.keys()]) {
      if (key.startsWith(`${sessionId}:`)) {
        this.kinds.delete(key);
      }
    }
  }
}
