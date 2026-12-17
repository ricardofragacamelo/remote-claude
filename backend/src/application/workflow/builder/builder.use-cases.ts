import { ModelNotAvailableError } from '@domain/agent-settings';
import type { Clock, IdGenerator } from '@domain/shared';
import {
  WorkflowBuilderAlreadyBoundError,
  WorkflowBuilderBusyError,
  WorkflowBuilderEndedError,
  WorkflowBuilderFolderNeededError,
  WorkflowNotFoundError,
} from '@domain/workflow';
import type { WorkflowBuilderEndedReason } from '@domain/workflow';
import type { WorkflowTrail, WorkflowTrailKind } from '../ports/run-engine.port';
import type { LocatedIssue, WorkflowCheckResult, WorkflowValidator } from '../validate-workflow';
import type { WorkflowDrawings } from '../workflow-drawings';
import { readTurn, refusalOf } from './builder-answers';
import type { BuilderAnswer, BuilderTurnEnd } from './builder-answers';
import { readAttachments } from './builder-attachments';
import type { BuilderAttachment } from './builder-attachments';
import {
  BUILDER_MAX_ROUNDS,
  BUILDER_OUTPUT_SCHEMA,
  correctionTurn,
  cutReply,
  describeCorrectionTurn,
  firstTurn,
  laterTurn,
} from './builder-context';
import type { BuilderIntent, ContextIssue, TextState, TurnExtras } from './builder-context';
import type {
  BuilderConversations,
  BuilderPurpose,
  BuilderTurn,
  Conversation,
  ConversationState,
  TurnFailure,
} from './builder-conversations';
import { changedBesidesDescription, cutDescription, withDescription } from './builder-description';
import type { BuilderFactsReader } from './builder-facts';
import type { BuilderFailure, BuilderFailures } from './builder-failures';
import { findingsOf } from './builder-findings';
import { focusedStep } from './builder-steps';
import type { BuilderFiles } from './ports/builder-files.port';
import type { BuilderModels, BuilderSessions } from './ports/builder-sessions.port';

/** What opening a conversation takes (plan 38, B-08; plan 41, D-01). */
export interface OpenConversation {
  readonly userId: string;
  /** Absent, `build`. */
  readonly purpose?: BuilderPurpose;
  /** `null` to write a new one, and for a `diagnose`, whose run says it. */
  readonly workflowId: string | null;
  /** `null` only for a `diagnose`: the folder of the step that failed (D-18). */
  readonly workspace: string | null;
  /** The agent, its model and its effort — each `null` for that agent's defaults. */
  readonly engine?: string | null;
  readonly model: string | null;
  readonly effort?: string | null;
  readonly locale: 'en' | 'pt-BR';
  /** The run a `diagnose` explains. */
  readonly runId?: string | null;
}

/** One request of the person (B-08; plan 41, D-01). */
export interface BuilderRequest {
  readonly prompt: string;
  readonly yaml: string;
  /** Absent, `build`; the step it is about; the files it mentions. */
  readonly intent?: BuilderIntent;
  readonly focus?: string | null;
  readonly attachments?: readonly string[];
}

/** Something of a conversation worth a log line — never a text (plan 41). */
export interface BuilderNote {
  readonly what:
    'proposalDropped' | 'focusMissing' | 'findingsCut' | 'attachmentRead' | 'descriptionUnreadable';
  readonly fields: Readonly<Record<string, string | number>>;
}

/** Who tells whom a conversation moved — a log line in production (S-52). */
export interface BuilderObserver {
  changed(conversation: Conversation, from: ConversationState): void;
  /** A gesture on a session that was gone or stopped already — said, never thrown (S-39). */
  ignored(conversation: Conversation, gesture: 'interrupt' | 'close', error: unknown): void;
  /** What was decided of an answer or a request without saying it to the person. */
  noted(conversation: Conversation, note: BuilderNote): void;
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

function issuesOf(check: WorkflowCheckResult): readonly ContextIssue[] {
  return check.errors.map((issue) => ({
    path: issue.path,
    line: issue.line,
    messageKey: issue.messageKey,
    params: issue.params,
  }));
}

/** The intents that answer without a proposal (plan 41, D-04, S-10). */
const WITHOUT_PROPOSAL: readonly BuilderIntent[] = ['explain', 'review'];

/** What a description that came with other changes is told, when the rounds ran out (S-13). */
function describeIssue(changed: readonly string[]): LocatedIssue {
  return {
    path: changed[0] ?? '',
    line: null,
    column: null,
    messageKey: 'workflow.builder.describeChanged',
    params: { changed: changed.join(', ') },
  };
}

/** What a conversation is opened on: its workflow, its folder and the failure it explains. */
interface Subject {
  readonly workflowId: string | null;
  readonly workflowName: string | null;
  readonly workspace: string;
  readonly failure: BuilderFailure | null;
}

/** The text of a request, checked. */
interface CheckedText {
  readonly text: TextState;
  readonly check: WorkflowCheckResult | null;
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
    private readonly failures: Pick<BuilderFailures, 'read'>,
    private readonly files: BuilderFiles,
  ) {}

  /**
   * Opens a conversation and its session (S-32) — with a workflow, for a new one, or on a run that
   * failed (plan 41, D-01).
   *
   * @throws {import('@domain/workflow').WorkflowNotFoundError} not the person's workflow (S-33)
   * @throws {ModelNotAvailableError} a model the engine does not list (S-20)
   * @throws {WorkflowBuilderFolderNeededError} a run with no folder, and none chosen (41 · S-100)
   * @throws whatever the run (41 · S-30…S-32) or the session refused with (S-18, S-19, S-21)
   */
  async open(request: OpenConversation): Promise<Conversation> {
    const purpose = request.purpose ?? 'build';
    const subject = await this.subjectOf(request);
    const engine = request.engine ?? null;
    await this.refuseUnknownModel(request.userId, request.model, subject.workspace, engine);
    const opened = await this.sessions.open({
      userId: request.userId,
      workflowId: subject.workflowId,
      workspace: subject.workspace,
      engine,
      model: request.model,
      effort: request.effort ?? null,
      outputSchema: BUILDER_OUTPUT_SCHEMA,
    });
    const conversation: Conversation = {
      id: this.ids.next(),
      userId: request.userId,
      purpose,
      ...subject,
      sessionId: opened.sessionId,
      engine,
      model: request.model,
      effort: request.effort ?? null,
      locale: request.locale,
      state: 'idle',
      round: 0,
      endedReason: null,
      turns: [],
      contextSent: false,
      lastText: null,
      lastRaw: null,
    };
    this.conversations.add(conversation);
    this.observer.changed(conversation, 'idle');
    await this.record(conversation, 'workflow.builderOpened', {
      engine,
      model: request.model,
      effort: request.effort ?? null,
      purpose,
      ...(subject.failure === null ? {} : { run: subject.failure.runId }),
    });
    return conversation;
  }

  /**
   * Hands a conversation that wrote a workflow to the workflow made of it (plan 41, B-07, D-06): it
   * goes on in its editor, on the same session, and who watches it is told.
   *
   * @throws {WorkflowBuilderAlreadyBoundError} it has one — also when another request got there first
   *   (41 · S-38…S-40)
   * @throws {import('@domain/workflow').WorkflowNotFoundError} not the person's workflow (41 · S-37)
   */
  async bind(id: string, userId: string, workflowId: string): Promise<Conversation> {
    const conversation = this.conversations.find(id, userId);
    this.refuseBound(conversation);
    const workflow = await this.workflows.read(workflowId, userId);
    this.refuseBound(conversation);
    conversation.workflowId = workflowId;
    conversation.workflowName = workflow.name;
    this.observer.changed(conversation, conversation.state);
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
   * @throws {import('@domain/workflow').WorkflowBuilderAttachmentError} a file it mentions does not
   *   go (41 · S-15…S-19) — nothing is sent
   */
  async turn(id: string, userId: string, request: BuilderRequest): Promise<Conversation> {
    const conversation = this.conversations.find(id, userId);
    this.refuseWhileBusy(conversation);
    const attachments = await this.attached(conversation, request.attachments ?? []);
    const checked = await this.checkedText(request.yaml, userId);
    const extras = this.extrasOf(conversation, request, checked, attachments);
    const prompt = await this.promptOf(conversation, request, checked.text, extras);
    // Another tab may have sent one while this one was read: the first one goes (S-54).
    this.refuseWhileBusy(conversation);
    const turn: BuilderTurn = {
      id: this.ids.next(),
      prompt: request.prompt,
      intent: extras.intent,
      focus: extras.focus?.name ?? null,
      attachments: attachments.map((file) => file.path),
      at: this.clock.now(),
      status: 'pending',
      reply: null,
      proposal: null,
      failure: null,
      findings: [],
      sent: 0,
    };
    this.conversations.push(conversation, turn);
    conversation.contextSent = true;
    conversation.lastText = request.yaml;
    conversation.lastRaw = checked.check?.raw ?? null;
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
    const read = readTurn(end);
    if (read.kind === 'failed') {
      return this.fail(conversation, turn, read.failure);
    }
    const answer = this.withinIntent(conversation, turn, read.answer);
    // The reply the person reads is the first one; a correction's is said only when it ends the loop.
    if (turn.reply === null || answer.yaml === null) {
      turn.reply = cutReply(answer.reply);
    }
    if (answer.yaml === null) {
      return this.settle(conversation, turn);
    }
    if (turn.intent === 'describe') {
      return this.described(conversation, turn, answer.yaml);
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

  /**
   * The answer, by what was asked (plan 41, D-04): an explanation and a review propose nothing, and
   * only a review has findings (S-10, S-24…S-27).
   */
  private withinIntent(
    conversation: Conversation,
    turn: BuilderTurn,
    answer: BuilderAnswer,
  ): BuilderAnswer {
    if (turn.intent === 'review') {
      const { findings, answered } = findingsOf(answer.findings, conversation.lastRaw);
      turn.findings = findings;
      if (answered > findings.length) {
        this.observer.noted(conversation, {
          what: 'findingsCut',
          fields: { answered, kept: findings.length },
        });
      }
    }
    if (answer.yaml === null || !WITHOUT_PROPOSAL.includes(turn.intent)) {
      return answer;
    }
    this.observer.noted(conversation, {
      what: 'proposalDropped',
      fields: { intent: turn.intent, length: answer.yaml.length },
    });
    return { ...answer, yaml: null };
  }

  /** A proposal checked: kept, or sent back while rounds are left (D-05, S-43…S-45). */
  private async proposed(
    conversation: Conversation,
    turn: BuilderTurn,
    yaml: string,
  ): Promise<void> {
    const check = await this.validator.check(yaml, conversation.userId);
    if (!check.valid && conversation.round < BUILDER_MAX_ROUNDS) {
      return this.again(conversation, turn, (round) => correctionTurn(issuesOf(check), round));
    }
    await this.propose(conversation, turn, yaml, check);
  }

  /**
   * The proposal of a description (plan 41, B-03, B-15): the text of the person with only that line
   * new. One that changes anything else is sent back; after the last round, it is said what it changed
   * (S-12, S-13). A text that did not read has nothing to compare with, and gets no proposal.
   */
  private async described(
    conversation: Conversation,
    turn: BuilderTurn,
    yaml: string,
  ): Promise<void> {
    const original = conversation.lastRaw;
    const answered = await this.validator.check(yaml, conversation.userId);
    if (original === null) {
      this.observer.noted(conversation, { what: 'descriptionUnreadable', fields: {} });
      return this.settle(conversation, turn);
    }
    const changed =
      answered.raw === null ? ['format'] : changedBesidesDescription(original, answered.raw);
    const description = answered.raw?.['description'];
    if (changed.length > 0 || typeof description !== 'string') {
      const what = changed.length > 0 ? changed : ['description'];
      return conversation.round < BUILDER_MAX_ROUNDS
        ? this.again(conversation, turn, (round) => describeCorrectionTurn(what, round))
        : this.propose(conversation, turn, yaml, {
            ...answered,
            valid: false,
            errors: [describeIssue(what)],
          });
    }
    const text = await this.describedText(conversation, yaml, cutDescription(description));
    await this.propose(
      conversation,
      turn,
      text,
      await this.validator.check(text, conversation.userId),
    );
  }

  /** The person's text with [description] in it, or [answered] when it is not laid out in lines. */
  private async describedText(
    conversation: Conversation,
    answered: string,
    description: string,
  ): Promise<string> {
    const text = conversation.lastText ?? '';
    const { span } = await this.validator.check(text, conversation.userId);
    return withDescription(text, span, description) ?? answered;
  }

  /** Sends the answer back to be corrected, one round more. */
  private again(
    conversation: Conversation,
    turn: BuilderTurn,
    prompt: (round: number) => string,
  ): Promise<void> {
    conversation.round += 1;
    this.move(conversation, 'fixing');
    return this.send(conversation, turn, prompt(conversation.round));
  }

  /** Keeps [yaml] as the proposal of [turn], as [check] found it. */
  private async propose(
    conversation: Conversation,
    turn: BuilderTurn,
    yaml: string,
    check: WorkflowCheckResult,
  ): Promise<void> {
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
      this.fail(conversation, turn, refusalOf(error));
    }
  }

  /** What the conversation is about, by its purpose (plan 41, D-01, D-05, D-06). */
  private async subjectOf(request: OpenConversation): Promise<Subject> {
    if (request.purpose === 'create') {
      return this.folderOf(request, { workflowId: null, workflowName: null, failure: null });
    }
    const runId = request.runId ?? null;
    const failure = runId === null ? null : await this.failures.read(runId, request.userId);
    const workflowId = failure === null ? request.workflowId : failure.workflowId;
    if (workflowId === null) {
      throw new WorkflowNotFoundError(runId ?? '');
    }
    const workflow = await this.workflows.read(workflowId, request.userId);
    return this.folderOf(request, { workflowId, workflowName: workflow.name, failure });
  }

  /** [about] with its folder: the one chosen, or the one of the failure (D-18). */
  private folderOf(request: OpenConversation, about: Omit<Subject, 'workspace'>): Subject {
    const workspace = request.workspace ?? about.failure?.workspace ?? null;
    if (workspace === null) {
      throw new WorkflowBuilderFolderNeededError(request.runId ?? '');
    }
    return { ...about, workspace };
  }

  private refuseBound(conversation: Conversation): void {
    if (conversation.workflowId !== null) {
      throw new WorkflowBuilderAlreadyBoundError(conversation.id);
    }
  }

  private refuseWhileBusy(conversation: Conversation): void {
    if (conversation.state === 'ended') {
      throw new WorkflowBuilderEndedError(conversation.id, conversation.endedReason ?? 'closed');
    }
    if (this.answering(conversation)) {
      throw new WorkflowBuilderBusyError(conversation.id);
    }
  }

  /** The files the request mentions, read now, each with a line in the log (41 · S-14…S-23). */
  private async attached(
    conversation: Conversation,
    paths: readonly string[],
  ): Promise<readonly BuilderAttachment[]> {
    const attachments = await readAttachments(this.files, conversation, paths);
    for (const { path, bytes } of attachments) {
      this.observer.noted(conversation, { what: 'attachmentRead', fields: { path, bytes } });
    }
    return attachments;
  }

  /** What goes with the request: its intent, the step it is about — when the text has it —, its files. */
  private extrasOf(
    conversation: Conversation,
    request: BuilderRequest,
    { check }: CheckedText,
    attachments: readonly BuilderAttachment[],
  ): TurnExtras {
    const step = request.focus ?? null;
    const focus = step === null || check === null ? null : focusedStep(request.yaml, check, step);
    if (step !== null && focus === null) {
      this.observer.noted(conversation, { what: 'focusMissing', fields: { step } });
    }
    return { intent: request.intent ?? 'build', focus, attachments };
  }

  private async promptOf(
    conversation: Conversation,
    request: BuilderRequest,
    text: TextState,
    extras: TurnExtras,
  ): Promise<string> {
    if (!conversation.contextSent) {
      const facts = await this.facts.read({
        userId: conversation.userId,
        workspace: conversation.workspace,
        engine: conversation.engine,
        locale: conversation.locale,
      });
      return firstTurn(facts, text, request.prompt, extras, {
        failure: conversation.failure,
        fresh: conversation.workflowId === null && request.yaml.trim() === '',
      });
    }
    const changed = request.yaml === conversation.lastText ? null : text;
    return laterTurn(request.prompt, changed, extras);
  }

  private async checkedText(yaml: string, userId: string): Promise<CheckedText> {
    if (yaml.trim() === '') {
      return { text: { yaml, errors: [] }, check: null };
    }
    const check = await this.validator.check(yaml, userId);
    return { text: { yaml, errors: issuesOf(check) }, check };
  }

  private async refuseUnknownModel(
    userId: string,
    model: string | null,
    workspace: string,
    engine: string | null,
  ): Promise<void> {
    if (model === null) {
      return;
    }
    const models = await this.models.list(userId, workspace, engine);
    if (models !== null && !models.some((listed) => listed.value === model)) {
      throw new ModelNotAvailableError(model);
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
      // A conversation that writes a new workflow has only itself to name until there is one.
      subjectId: conversation.workflowId ?? conversation.id,
      subjectLabel: conversation.workflowName ?? conversation.workspace,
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
