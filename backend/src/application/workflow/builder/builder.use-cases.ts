import { ModelNotAvailableError } from '@domain/agent-settings';
import type { Clock, IdGenerator } from '@domain/shared';
import {
  WorkflowBuilderBusyError,
  WorkflowBuilderEndedError,
  WorkflowBuilderOutputInvalidError,
} from '@domain/workflow';
import type { WorkflowBuilderEndedReason } from '@domain/workflow';
import type { WorkflowTrail, WorkflowTrailKind } from '../ports/run-engine.port';
import type { WorkflowCheckResult, WorkflowValidator } from '../validate-workflow';
import type { WorkflowDrawings } from '../workflow-drawings';
import {
  BUILDER_MAX_ROUNDS,
  BUILDER_OUTPUT_SCHEMA,
  correctionTurn,
  cutReply,
  firstTurn,
  laterTurn,
} from './builder-context';
import type { ContextIssue, TextState } from './builder-context';
import type {
  BuilderConversations,
  BuilderTurn,
  Conversation,
  ConversationState,
  TurnFailure,
} from './builder-conversations';
import type { BuilderFactsReader } from './builder-facts';
import type { BuilderModels, BuilderSessions } from './ports/builder-sessions.port';

/** What opening a conversation takes (plan 38, B-08). */
export interface OpenConversation {
  readonly userId: string;
  readonly workflowId: string;
  readonly workspace: string;
  readonly model: string | null;
  readonly locale: 'en' | 'pt-BR';
}

/** One request of the person (B-08). */
export interface BuilderRequest {
  readonly prompt: string;
  readonly yaml: string;
}

/** How the turn of the assistant's session ended — what the fact `session.turnCompleted` says. */
export interface BuilderTurnEnd {
  readonly sessionId: string;
  readonly outcome: string;
  readonly structured: Readonly<Record<string, unknown>> | null;
  readonly outputInvalid: boolean;
}

/** Who tells whom a conversation moved — a log line in production (S-52). */
export interface BuilderObserver {
  changed(conversation: Conversation, from: ConversationState): void;
  /** A gesture on a session that was gone or stopped already — said, never thrown (S-39). */
  ignored(conversation: Conversation, gesture: 'interrupt' | 'close', error: unknown): void;
}

/** The workflow a conversation helps with: it must be the person's (S-33). */
export interface BuilderWorkflows {
  read(workflowId: string, userId: string): Promise<{ readonly name: string }>;
}

/** Why the session of a conversation ended, from the reason the session closed with (S-56). */
export function endedReasonOf(reason: string): WorkflowBuilderEndedReason {
  if (reason === 'idleTimeout') {
    return 'idle';
  }
  return reason === 'failed' ? 'failed' : 'closed';
}

/** What a turn that did not complete says, by its canonical outcome (S-60, D-24). */
const OUTCOME_KEYS: Readonly<Record<string, string>> = {
  limitReached: 'workflow.builder.limitReached',
  budgetExceeded: 'workflow.builder.budgetExceeded',
  cancelled: 'workflow.builder.cancelled',
};

function outcomeFailure(outcome: string): TurnFailure {
  const messageKey = OUTCOME_KEYS[outcome] ?? 'workflow.builder.failed';
  return { code: 'AGENT_UNAVAILABLE', messageKey, params: {} };
}

const OUTPUT_INVALID = new WorkflowBuilderOutputInvalidError();

/** The answer of a turn, when it has the shape of the schema (D-09). */
function answerOf(
  end: BuilderTurnEnd,
): { readonly reply: string; readonly yaml: string | null } | null {
  const structured = end.structured;
  if (end.outputInvalid || structured === null || typeof structured['reply'] !== 'string') {
    return null;
  }
  const yaml = structured['yaml'];
  if (yaml !== null && typeof yaml !== 'string') {
    return null;
  }
  return { reply: structured['reply'], yaml };
}

/**
 * What a turn's end is (S-40, S-60): an answer, or why it is not one — the engine stopped, or the
 * output has not the shape. An output the engine gave up shaping ends the turn `failed` too: then the
 * output is the reason.
 */
function readTurn(
  end: BuilderTurnEnd,
):
  | { readonly kind: 'failed'; readonly failure: TurnFailure }
  | { readonly kind: 'answered'; readonly reply: string; readonly yaml: string | null } {
  if (end.outcome !== 'completed' && !end.outputInvalid) {
    return { kind: 'failed', failure: outcomeFailure(end.outcome) };
  }
  const answer = answerOf(end);
  return answer === null
    ? {
        kind: 'failed',
        failure: { code: OUTPUT_INVALID.code, messageKey: OUTPUT_INVALID.messageKey, params: {} },
      }
    : { kind: 'answered', ...answer };
}

function issuesOf(check: WorkflowCheckResult): readonly ContextIssue[] {
  return check.errors.map((issue) => ({
    path: issue.path,
    line: issue.line,
    messageKey: issue.messageKey,
    params: issue.params,
  }));
}

/**
 * The conversations with the workflow assistant (plan 38, B-08…B-11; ADR-032): open one with a
 * read-only session of the agent, send it a request with the context it needs, run the loop that
 * sends a broken proposal back until it passes or the rounds run out, and end it. In memory (D-07).
 */
export class WorkflowBuilder {
  constructor(
    private readonly workflows: BuilderWorkflows,
    private readonly sessions: BuilderSessions,
    private readonly models: BuilderModels,
    private readonly facts: BuilderFactsReader,
    private readonly validator: WorkflowValidator,
    private readonly drawings: WorkflowDrawings,
    private readonly conversations: BuilderConversations,
    private readonly trail: WorkflowTrail,
    private readonly observer: BuilderObserver,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /**
   * Opens a conversation and its session (S-32).
   *
   * @throws {import('@domain/workflow').WorkflowNotFoundError} not the person's workflow (S-33)
   * @throws {ModelNotAvailableError} a model the engine does not list (S-20)
   * @throws whatever the session refused with (S-18, S-19, S-21)
   */
  async open(request: OpenConversation): Promise<Conversation> {
    const workflow = await this.workflows.read(request.workflowId, request.userId);
    await this.refuseUnknownModel(request);
    const opened = await this.sessions.open({
      userId: request.userId,
      workflowId: request.workflowId,
      workspace: request.workspace,
      model: request.model,
      outputSchema: BUILDER_OUTPUT_SCHEMA,
    });
    const conversation: Conversation = {
      id: this.ids.next(),
      userId: request.userId,
      workflowId: request.workflowId,
      workflowName: workflow.name,
      sessionId: opened.sessionId,
      workspace: request.workspace,
      model: request.model,
      locale: request.locale,
      state: 'idle',
      round: 0,
      endedReason: null,
      turns: [],
      contextSent: false,
      lastText: null,
    };
    this.conversations.add(conversation);
    this.observer.changed(conversation, 'idle');
    await this.record(conversation, 'workflow.builderOpened', { model: request.model });
    return conversation;
  }

  /** The conversation, as it is now (S-37). @throws {WorkflowBuilderNotFoundError} */
  read(id: string, userId: string): Conversation {
    return this.conversations.find(id, userId);
  }

  /**
   * Sends a request (S-34): the whole context the first time, the request — and the text when it
   * changed — afterwards (D-10).
   *
   * @throws {WorkflowBuilderNotFoundError} (S-38)
   * @throws {WorkflowBuilderEndedError} its session ended (S-56)
   * @throws {WorkflowBuilderBusyError} a request is still being answered (S-54)
   */
  async turn(id: string, userId: string, request: BuilderRequest): Promise<Conversation> {
    const conversation = this.conversations.find(id, userId);
    if (conversation.state === 'ended') {
      throw new WorkflowBuilderEndedError(id, conversation.endedReason ?? 'closed');
    }
    if (conversation.state === 'thinking' || conversation.state === 'fixing') {
      throw new WorkflowBuilderBusyError(id);
    }
    const text = await this.textState(request.yaml, userId);
    const prompt = await this.promptOf(conversation, request, text);
    const turn: BuilderTurn = {
      id: this.ids.next(),
      prompt: request.prompt,
      at: this.clock.now(),
      status: 'pending',
      reply: null,
      proposal: null,
      failure: null,
      sent: 0,
    };
    this.conversations.push(conversation, turn);
    conversation.contextSent = true;
    conversation.lastText = request.yaml;
    conversation.round = 0;
    this.move(conversation, 'thinking');
    await this.send(conversation, turn, prompt);
    return conversation;
  }

  /**
   * Ends a conversation and its session (S-39): interrupts a turn in course — whose answer, if it
   * comes, is dropped (S-57). An id nobody has is done already; another person's is not found.
   */
  async end(id: string, userId: string): Promise<void> {
    const found = this.conversations.peek(id);
    if (found === undefined) {
      return;
    }
    const conversation = this.conversations.find(id, userId);
    this.conversations.remove(conversation);
    if (conversation.state === 'thinking' || conversation.state === 'fixing') {
      await this.quietly(conversation, 'interrupt', () =>
        this.sessions.interrupt(conversation.sessionId, userId),
      );
    }
    if (conversation.state !== 'ended') {
      await this.quietly(conversation, 'close', () =>
        this.sessions.close(conversation.sessionId, userId),
      );
      // Whoever still watches it — another tab — learns it ended (plan 39, S-37).
      conversation.endedReason = 'closed';
      this.move(conversation, 'ended');
    }
    await this.record(conversation, 'workflow.builderClosed', { reason: 'closedByPerson' });
  }

  /** The turn of a conversation's session ended (B-09): an answer, a correction, or a failure. */
  async turnEnded(end: BuilderTurnEnd): Promise<void> {
    const conversation = this.conversations.ofSession(end.sessionId);
    const turn = conversation?.turns.at(-1);
    if (conversation === undefined || turn === undefined || !this.answering(conversation)) {
      return;
    }
    const answer = readTurn(end);
    if (answer.kind === 'failed') {
      return this.fail(conversation, turn, answer.failure);
    }
    // The reply the person reads is the first one; a correction's is said only when it ends the loop.
    if (turn.reply === null || answer.yaml === null) {
      turn.reply = cutReply(answer.reply);
    }
    if (answer.yaml === null) {
      return this.settle(conversation, turn);
    }
    await this.proposed(conversation, turn, answer.yaml);
  }

  /** The session of a conversation ended by itself (S-56): the conversation ends with it. */
  async sessionEnded(sessionId: string, reason: string): Promise<void> {
    const conversation = this.conversations.ofSession(sessionId);
    if (conversation === undefined || conversation.state === 'ended') {
      return;
    }
    const turn = conversation.turns.at(-1);
    const answering = this.answering(conversation);
    conversation.endedReason = endedReasonOf(reason);
    if (answering && turn !== undefined) {
      turn.status = 'failed';
      turn.failure = {
        code: 'WORKFLOW_BUILDER_ENDED',
        messageKey: 'workflow.error.builderEnded',
        params: { reason: conversation.endedReason },
      };
    }
    this.move(conversation, 'ended');
    await this.record(conversation, 'workflow.builderClosed', { reason: conversation.endedReason });
  }

  private answering(conversation: Conversation): boolean {
    return conversation.state === 'thinking' || conversation.state === 'fixing';
  }

  /** A proposal checked: kept, or sent back while rounds are left (D-05, S-43…S-45). */
  private async proposed(
    conversation: Conversation,
    turn: BuilderTurn,
    yaml: string,
  ): Promise<void> {
    const check = await this.validator.check(yaml, conversation.userId);
    if (!check.valid && conversation.round < BUILDER_MAX_ROUNDS) {
      conversation.round += 1;
      this.move(conversation, 'fixing');
      await this.send(conversation, turn, correctionTurn(issuesOf(check), conversation.round));
      return;
    }
    turn.proposal = {
      yaml,
      valid: check.valid,
      errors: check.errors,
      rounds: conversation.round,
      graph: this.drawings.ofCheck(check),
    };
    await this.record(conversation, 'workflow.builderProposed', {
      valid: check.valid,
      rounds: conversation.round,
      errors: check.errors.length,
    });
    this.settle(conversation, turn);
  }

  private settle(conversation: Conversation, turn: BuilderTurn): void {
    turn.status = 'answered';
    conversation.round = 0;
    this.move(conversation, 'ready');
  }

  private fail(conversation: Conversation, turn: BuilderTurn, failure: TurnFailure): void {
    turn.status = 'failed';
    turn.failure = failure;
    conversation.round = 0;
    this.move(conversation, 'ready');
  }

  /** [prompt] to the session; a refusal fails the turn, with its code (S-60). */
  private async send(conversation: Conversation, turn: BuilderTurn, prompt: string): Promise<void> {
    try {
      await this.sessions.prompt(conversation.sessionId, conversation.userId, prompt);
      turn.sent += 1;
      // Whoever watches learns the prompt went, before the session shows it (plan 39, D-11).
      this.observer.changed(conversation, conversation.state);
    } catch (error) {
      const coded = error as { code?: unknown; messageKey?: unknown; params?: unknown };
      this.fail(conversation, turn, {
        code: typeof coded.code === 'string' ? coded.code : 'AGENT_UNAVAILABLE',
        messageKey:
          typeof coded.messageKey === 'string' ? coded.messageKey : 'workflow.builder.failed',
        params:
          typeof coded.params === 'object' && coded.params !== null
            ? (coded.params as Record<string, unknown>)
            : {},
      });
    }
  }

  private async promptOf(
    conversation: Conversation,
    request: BuilderRequest,
    text: TextState,
  ): Promise<string> {
    if (!conversation.contextSent) {
      const facts = await this.facts.read({
        userId: conversation.userId,
        workspace: conversation.workspace,
        locale: conversation.locale,
      });
      return firstTurn(facts, text, request.prompt);
    }
    return laterTurn(request.prompt, request.yaml === conversation.lastText ? null : text);
  }

  private async textState(yaml: string, userId: string): Promise<TextState> {
    if (yaml.trim() === '') {
      return { yaml, errors: [] };
    }
    return { yaml, errors: issuesOf(await this.validator.check(yaml, userId)) };
  }

  private async refuseUnknownModel(request: OpenConversation): Promise<void> {
    if (request.model === null) {
      return;
    }
    const models = await this.models.list(request.userId, request.workspace);
    if (models !== null && !models.some((model) => model.value === request.model)) {
      throw new ModelNotAvailableError(request.model);
    }
  }

  private move(conversation: Conversation, state: ConversationState): void {
    const from = conversation.state;
    conversation.state = state;
    this.observer.changed(conversation, from);
  }

  /** A fact of the conversation for the trail — the workflow, never a request nor a text (S-59). */
  private record(
    conversation: Conversation,
    kind: WorkflowTrailKind,
    details: Readonly<Record<string, string | number | boolean | null>>,
  ): Promise<void> {
    return this.trail.record({
      userId: conversation.userId,
      kind,
      subjectId: conversation.workflowId,
      subjectLabel: conversation.workflowName,
      details: { conversation: conversation.id, workspace: conversation.workspace, ...details },
      at: this.clock.now(),
    });
  }

  /** A gesture on a session that may be gone already: what failed is said by the session itself. */
  private async quietly(
    conversation: Conversation,
    name: 'interrupt' | 'close',
    gesture: () => Promise<void>,
  ): Promise<void> {
    try {
      await gesture();
    } catch (error) {
      // The session is gone or stopped already — ending the conversation is what was asked.
      this.observer.ignored(conversation, name, error);
    }
  }
}
