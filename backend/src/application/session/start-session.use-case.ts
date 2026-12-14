import type { RecordAuditEventUseCase } from '@application/audit';
import type { NoticeStore } from '@application/notice';
import { AgentUnavailableError, hasCapability, requireCapability } from '@domain/engine';
import type { ConversationRef, EngineCapabilities } from '@domain/engine';
import type { SessionFactRecorder } from './session-fact-recorder';
import type { Clock, IdGenerator } from '@domain/shared';
import type { SessionNoticePayload } from '@remote-claude/contracts';
import {
  EffortUnsupportedError,
  forkPointOf,
  refuseUnsupportedEffort,
  resumeStrategyFor,
  Session,
  SessionForkRejectedError,
  SessionId,
  SessionNotFoundError,
} from '@domain/session';
import type { PermissionMode, ResumeStrategy, SessionCloseReason } from '@domain/session';
import type { WorkspacePath } from '@domain/workspace';
import type { ModelCatalog } from './command-catalog';
import type { StartSessionCommand } from './commands/start-session.command';
import type { EngineRegistry } from './engine-registry';
import type {
  AgentEnginePort,
  AgentSessionHandle,
  AgentSessionStart,
  EngineTurnUsage,
  SessionConversation,
  SessionEvent,
} from './ports/agent-engine.port';
import type { UsageRecorder } from './ports/usage-recorder.port';
import type { TurnAdmission } from './ports/turn-admission.port';
import { controlOf } from './ports/agent-engine.port';
import type { ResumableConversationSource } from './ports/resumable-conversation.source';
import type {
  DefaultsFrom,
  SessionConfiguration,
  SessionConfigurationSource,
} from './ports/session-configuration.source';
import type { SessionBroadcaster } from './ports/session-broadcaster.port';
import type { SessionExtensionPathsSource } from './ports/session-extension-paths.source';
import type { SessionMcpServersSource } from './ports/session-mcp-servers.source';
import type { SessionOriginRepository } from './ports/session-origin.repository';
import type { WorkspaceResolver } from './ports/workspace-resolver.port';
import { observedStatus } from './session-status';
import { handOverPrompt } from './prompt-hand-over';
import type { LiveSession, SessionRegistry } from './session-registry';

/**
 * What the installation opens a session with when the client states no preference: the model of
 * each engine that configures one — an engine's model means nothing to another (plan 28, B-37) —
 * and the mode, which is canonical and every engine's.
 */
export interface SessionDefaults {
  readonly models: Readonly<Record<string, string>>;
  readonly permissionMode: PermissionMode;
}

/**
 * The name a session's model is shown by when neither the client, nor a default, nor the
 * configuration named one for its engine: the installation's own default model.
 */
export const INSTALLATION_DEFAULT_MODEL = 'default';

/** The model a session of [engine] opens with when nobody chose one. */
export function defaultModelOf(defaults: SessionDefaults, engine: string): string {
  return defaults.models[engine] ?? INSTALLATION_DEFAULT_MODEL;
}

/**
 * Where a new conversation is recorded as ours. The engine mints its id ({@link AgentEnginePort}),
 * and the record comes before the subprocess: a record without the id handed to the engine would
 * name a transcript that never exists.
 */
export interface SessionProvenance {
  readonly origins: SessionOriginRepository;
}

/** What continuing a conversation needs beyond opening one: where to ask about it, and the trail. */
export interface SessionResumption {
  readonly conversations: ResumableConversationSource;

  /** Picking a conversation up again is a fact of the trail, written before anything is spawned. */
  readonly trail: RecordAuditEventUseCase;
}

/** A session a `session.start` answered with. */
export interface StartedSession {
  readonly session: Session;
  readonly conversation: SessionConversation;

  /** What the session can do, as its engine announced it (ADR-025). */
  readonly capabilities: EngineCapabilities;

  /**
   * The conversation was already live for the caller, and nothing was spawned: the caller joins
   * the session that holds it. Resuming what is live is an attach (S-24).
   */
  readonly joined: boolean;

  /** What the defaults gave the session beyond its model and mode — what `session.started` says. */
  readonly applied: {
    readonly effort: string | null;
    readonly outputStyle: string | null;
    readonly defaultsFrom: DefaultsFrom;
  };
}

/** What a session opens with when nobody configured anything: the client's choice, as before. */
function asChosen(command: StartSessionCommand): SessionConfiguration {
  return {
    model: command.model,
    permissionMode: command.permissionMode,
    effort: command.effort ?? null,
    thinking: null,
    outputStyle: null,
    fallbackModel: null,
    defaultsFrom: command.model === null ? 'installation' : 'client',
  };
}

/**
 * Opens a session of a coding agent on a workspace — a new conversation, or one continued.
 *
 * The order of the first two steps is the security of the product: the path clears the allowlist
 * **before** a slot is taken and long before a subprocess exists, because `cwd` of the engine's
 * start call is exactly that path. A session that got as far as spawning on an unchecked directory
 * is a shell on the user's machine.
 *
 * The third step is the provenance, and it too comes before the subprocess. It is what later says
 * that the conversation is ours — and so whose it is, and whether a resume may write into it
 * ([D-04](../../../../docs/plans/04-transcript-and-resume/decisions.md)). A session whose origin
 * could not be recorded is not opened: it would read as somebody else's for the rest of its life.
 *
 * A resume adds three rules of its own (B-10…B-13):
 *
 * - **the origin decides how** — ours continues in its file, one begun elsewhere is forked under a
 *   new id of ours. See `resumeStrategyFor`;
 * - **what is live is joined, never spawned again** — a second `query()` on one conversation is two
 *   writers in one JSONL (S-24), and two resumes arriving together are one (S-25);
 * - **it is written to the trail before anything is spawned** (S-27), and a trail that cannot take
 *   it is a resume that does not happen — the same rule an approval follows.
 */
export class StartSessionUseCase {
  /** Resumes in flight, by caller and conversation, so a second one joins the first (S-25). */
  private readonly resuming = new Map<string, Promise<StartedSession>>();

  constructor(
    private readonly workspaces: WorkspaceResolver,
    private readonly registry: SessionRegistry,
    private readonly engines: EngineRegistry,
    private readonly broadcaster: SessionBroadcaster,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
    private readonly defaults: SessionDefaults,
    private readonly provenance: SessionProvenance,
    private readonly resumption: SessionResumption,
    private readonly models: ModelCatalog | null = null,
    private readonly configuration: SessionConfigurationSource | null = null,
    private readonly mcpServers: SessionMcpServersSource | null = null,
    private readonly extensionPaths: SessionExtensionPathsSource | null = null,
    // Where a `session.notice` goes once the engine itself never writes it anywhere durable
    // (Plan 27, F7, D-15) — `null` only in a caller that never wires one, which never persists.
    private readonly notices: NoticeStore | null = null,
    // Where what each turn used and cost is handed over (plan 16, D-20) — `null` only in a caller
    // that never wires one, which then records no usage.
    private readonly usage: UsageRecorder | null = null,
    // Whether a new turn may enter (plan 16, B-26) — asked before a slot is taken.
    private readonly admission: TurnAdmission | null = null,
    // What the session's facts are handed over to (plan 32, B-15) — `null` in a caller that wires
    // none, which then tells no workflow anything.
    private readonly facts: SessionFactRecorder | null = null,
  ) {}

  /**
   * @throws {import('@domain/workspace').WorkspaceNotAllowedError} path outside every root (S-23)
   * @throws {import('@domain/engine').InvalidConversationRefError} an engine that is not enabled, or
   *   a resume id that engine never hands out
   * @throws {SessionNotFoundError} a conversation that does not exist in that workspace, or is
   *   somebody else's — the same answer (S-22)
   * @throws {import('@domain/session').SessionLimitReachedError} the installation is full (S-26)
   * @throws whatever recording the provenance or the trail threw — and then nothing was spawned
   */
  async execute(command: StartSessionCommand): Promise<StartedSession> {
    const workspace = await this.workspaces.resolve(command.workspacePath, command.userId);
    this.refuseEffortTheEngineLacks(command);
    this.refuseSchemaTheEngineLacks(command);
    this.refuseUnsupportedEffort(command, workspace);

    if (command.resumeFrom === null) {
      const engine =
        command.engine == null ? this.engines.default : this.engines.require(command.engine);
      return this.launch(command, workspace, engine, async (session) => ({
        ref: await this.recordOrigin(engine, session),
        resumedFrom: null,
      }));
    }

    const id = this.engines.conversation(command.resumeFrom.engine, command.resumeFrom.id);

    return command.forkAt == null
      ? this.resume(command, workspace, id)
      : this.fork(command, workspace, id, command.forkAt);
  }

  /**
   * An effort the engine does not announce is refused before anything is spawned (plan 28, B-28, S-84):
   * no model of it takes the level.
   *
   * @throws {import('@domain/session').EffortUnsupportedError}
   */
  private refuseEffortTheEngineLacks(command: StartSessionCommand): void {
    const engine = this.engines.require(this.engineNamedBy(command));

    if (command.effort != null && !engine.capabilities.effortLevels.includes(command.effort)) {
      throw new EffortUnsupportedError(command.effort, this.modelOf(command));
    }
  }

  /**
   * A schema asked of an engine without `structuredOutput` is refused before anything is spawned
   * (plan 32, S-127): the capability comes first, and the engine is never asked.
   *
   * @throws {import('@domain/engine').EngineCapabilityUnavailableError}
   */
  private refuseSchemaTheEngineLacks(command: StartSessionCommand): void {
    if (command.outputSchema != null) {
      const engine = this.engines.require(this.engineNamedBy(command));
      requireCapability(engine.engine.value, engine.capabilities, 'structuredOutput');
    }
  }

  /** The engine [command] opens a session on: the resumed conversation's, the named one, the default. */
  private engineNamedBy(command: StartSessionCommand): string {
    return (
      command.resumeFrom?.engine ??
      (command.engine == null ? this.engines.default.engine.value : command.engine)
    );
  }

  /** The model [command] names, or the default of the engine it opens on. */
  private modelOf(command: StartSessionCommand): string {
    return command.model ?? defaultModelOf(this.defaults, this.engineNamedBy(command));
  }

  /**
   * An effort the model is known not to take is refused before anything is spawned (D-16, S-171).
   * Known only from a list the installation gave for this workspace; with none, nothing is refused.
   *
   * @throws {import('@domain/session').EffortUnsupportedError}
   */
  private refuseUnsupportedEffort(command: StartSessionCommand, workspace: WorkspacePath): void {
    const models = this.models?.latestFor(workspace.value) ?? null;

    if (command.effort != null && models !== null) {
      refuseUnsupportedEffort(models, this.modelOf(command), command.effort);
    }
  }

  /**
   * Edit-and-resend (plan 08, D-19): a new conversation that continues `id` up to **before** the
   * prompt `messageId`, always under a new id — the original stays as it was, readable. Forking from
   * the first prompt keeps nothing, and is a fresh conversation.
   *
   * @throws {SessionNotFoundError} the conversation is not one the caller may continue here
   * @throws {import('@domain/session').ForkPointUnknownError} `messageId` is not one of its prompts
   */
  private async fork(
    command: StartSessionCommand,
    workspace: WorkspacePath,
    id: ConversationRef,
    messageId: string,
  ): Promise<StartedSession> {
    const { conversations, trail } = this.resumption;
    const candidate = await conversations.find(id);

    if (
      candidate === null ||
      resumeStrategyFor(candidate, { userId: command.userId, workspace }) === null
    ) {
      throw new SessionNotFoundError(id.id);
    }

    const point = forkPointOf(await conversations.chainOf(id), messageId);
    const at =
      point.kind === 'after' ? { keepUpTo: point.keepUpTo, dropsTurn: point.dropsTurn } : null;

    const engine = this.engines.require(id.engine);

    return this.launch(
      command,
      workspace,
      engine,
      async (session) => {
        const ref = await this.recordOrigin(engine, session);

        if (at === null) {
          return { ref, resumedFrom: null };
        }

        await trail.execute({
          userId: session.ownerId,
          kind: 'session.forked',
          subjectId: id.id,
          subjectLabel: workspace.value,
          // The engine of the conversation, so the trail can lead back to it (plan 14, B-26).
          details: { engine: id.engine.value },
          at: session.openedAt,
        });

        return { ref, resumedFrom: id };
      },
      at,
    );
  }

  /** Joins what is live, joins what is starting, and only otherwise continues the conversation. */
  private async resume(
    command: StartSessionCommand,
    workspace: WorkspacePath,
    id: ConversationRef,
  ): Promise<StartedSession> {
    const live = this.registry.findConversation(id, command.userId);

    if (live !== null) {
      return joined(live);
    }

    // Checked and set with no `await` in between, so two resumes arriving together cannot both
    // find the map empty.
    const key = `${command.userId.value} ${id.key}`;
    const inFlight = this.resuming.get(key);

    if (inFlight !== undefined) {
      return { ...(await inFlight), joined: true };
    }

    const resuming = this.continueConversation(command, workspace, id);
    this.resuming.set(key, resuming);

    try {
      return await resuming;
    } finally {
      this.resuming.delete(key);
    }
  }

  private async continueConversation(
    command: StartSessionCommand,
    workspace: WorkspacePath,
    id: ConversationRef,
  ): Promise<StartedSession> {
    const candidate = await this.resumption.conversations.find(id);
    const strategy =
      candidate === null
        ? null
        : resumeStrategyFor(candidate, { userId: command.userId, workspace });

    if (strategy === null) {
      throw new SessionNotFoundError(id.id);
    }

    const engine = this.engines.require(id.engine);

    return this.launch(command, workspace, engine, async (session) => {
      const conversation = await this.conversationFor(engine, session, id, strategy);

      await this.resumption.trail.execute({
        userId: session.ownerId,
        kind: strategy === 'fork' ? 'session.forked' : 'session.resumed',
        subjectId: id.id,
        // The workspace, and never the summary: the summary is the first prompt, and nothing the
        // conversation said is copied into this database (S-28).
        subjectLabel: workspace.value,
        // The engine of the conversation, so the trail can lead back to it (plan 14, B-26).
        details: { engine: id.engine.value },
        at: session.openedAt,
      });

      return conversation;
    });
  }

  /** In place keeps the id; a fork gets one of ours, recorded as ours before it exists. */
  private async conversationFor(
    engine: AgentEnginePort,
    session: Session,
    id: ConversationRef,
    strategy: ResumeStrategy,
  ): Promise<SessionConversation> {
    return strategy === 'fork'
      ? { ref: await this.recordOrigin(engine, session), resumedFrom: id }
      : { ref: id, resumedFrom: id };
  }

  /**
   * Takes a slot, settles the conversation, spawns, and registers.
   *
   * @param conversationFor what the conversation is. It runs once the session has an id and before
   *   anything is spawned — that is where the provenance and the trail are written.
   */
  private async launch(
    command: StartSessionCommand,
    workspace: WorkspacePath,
    engine: AgentEnginePort,
    conversationFor: (session: Session) => Promise<SessionConversation>,
    forkAt: AgentSessionStart['forkAt'] = null,
  ): Promise<StartedSession> {
    // A budget that refuses new turns refuses a new session too — before a slot is taken, so a
    // refusal spawns nothing and holds no place (plan 16, S-103).
    await this.admission?.admit(command.userId, workspace);

    // The configuration of the owner, put together with what the client chose — before a slot is
    // taken: a session never spawns on defaults nobody could read (plan 13, B-15).
    const applied = await this.configured(command, workspace, engine.engine.value);

    // Taken before anything is spawned, and given back in the `finally`. Checking the count and
    // only then awaiting a subprocess would let two starts both see room and both spawn, which is
    // the orphan the limit exists to prevent.
    const session = Session.open({
      id: SessionId.create(this.ids.next()),
      ownerId: command.userId,
      workspace,
      model: applied.model ?? defaultModelOf(this.defaults, engine.engine.value),
      permissionMode: applied.permissionMode ?? this.defaults.permissionMode,
      openedAt: this.clock.now(),
      openedFrom: command.openedFrom,
      ...(command.startedBy === undefined ? {} : { startedBy: command.startedBy }),
      ...(command.approval === undefined ? {} : { approval: command.approval }),
    });
    this.registry.reserve();

    try {
      const conversation = await conversationFor(session);
      this.registry.announce(session, conversation);
      const extensionPaths = await this.resolveExtensionPaths(command.userId, engine.engine.value);
      const usageBaseline = await this.usageBaselineOf(conversation);

      const handle = await engine.start({
        sessionId: session.id,
        workspace,
        model: applied.model,
        permissionMode: session.permissionMode,
        conversation,
        effort: applied.effort,
        thinking: applied.thinking,
        outputStyle: applied.outputStyle,
        fallbackModel: applied.fallbackModel,
        outputSchema: command.outputSchema ?? null,
        skills: applied.skills,
        forkAt,
        extensionPaths,
        usageBaseline,
        onEvent: (event) => {
          this.onEvent(session, event);
        },
        onTurnUsage: (usage) => {
          this.recordUsage(session, conversation, usage);
        },
        onClosed: (reason) => {
          this.onClosed(session, reason);
        },
        onForkRejected: () => {
          // Said once, and not retried: the CLI refuses the same point the same way every time.
          // The screen offers the plain resume instead (S-164).
          this.broadcaster.publishError(
            session.id,
            new SessionForkRejectedError((conversation.resumedFrom ?? conversation.ref).id),
          );
        },
      });

      // The subprocess is up and nothing is running in it: that is `idle`, and it is what
      // `session.started` means. Without this the machine stays in `starting`, which reaches only
      // `idle` and `closed` — so the first delta of the first turn would find an illegal
      // transition, be dropped by `observe`, and leave the status frozen for the life of the
      // session.
      session.observe('idle');
      await this.composeMcpServers(command, engine, workspace, handle, session.id);
      this.registry.add({ session, handle, conversation });
      this.facts?.started(session, conversation);

      return {
        session,
        conversation,
        capabilities: handle.capabilities,
        joined: false,
        applied: appliedOf(applied),
      };
    } finally {
      // A start that failed is listed as starting no longer; one that succeeded already moved to
      // the live sessions, and withdrawing it is a no-op.
      this.registry.withdraw(session.id);
      this.registry.release();
    }
  }

  /**
   * What an engine's own extension contributes to this session's start, opaque to this use case
   * (plan 13, B-27): `[]` when nothing composes it at all (`this.extensionPaths === null`, the same
   * optionality every other cross-module source here already has). Unlike MCP servers, this is
   * asked *before* `engine.start()`, because the engine's own process only reads its equivalent of
   * this list when it begins — there is no later hand-over for it to arrive through.
   */
  private async resolveExtensionPaths(
    userId: StartSessionCommand['userId'],
    engine: string,
  ): Promise<readonly string[]> {
    if (this.extensionPaths === null) {
      return [];
    }
    return this.extensionPaths.pathsFor({ userId, engine });
  }

  /**
   * Hands the engine the MCP servers this session opens with — after it starts, never in its
   * options (plan 13, B-21, D-02): a server composed here never reaches the engine's own argv.
   * A no-op for an engine without the `mcp` capability, or when nothing composes the servers at
   * all (`this.mcpServers === null`, the same optionality `SessionConfigurationSource` already
   * has). A failure here fails the whole start — the same "nothing is spawned on a half-read state"
   * rule the configuration and the provenance already follow.
   *
   * Publishes the first `session.mcpStatusChanged` once the servers are handed over, but only when
   * there is at least one (plan 13, B-22): a session with none configured has nothing to say, and
   * publishing an empty list anyway would consume a `seq` announcing silence — every session, the
   * overwhelming majority of which compose none, would carry one more event than it does today. A
   * session that composes at least one is never left to guess the initial status from nothing, the
   * way a live session is never left to guess the status of a toggle or a reconnect either.
   *
   * Only the handover is fail-closed (D-02's own guarantee: a session never runs with servers that
   * were not actually composed). Reading the status back for this first publish is not — a session
   * whose engine cannot answer that one extra, informational question still opens; the client
   * recovers the same way a missed event always recovers, by reading `GET
   * /sessions/:id/mcp-servers` itself (S-95). The failure is not swallowed quietly: the engine's own
   * adapter already logs it, the same way it logs every failed control request.
   */
  private async composeMcpServers(
    { userId, startedBy }: Pick<StartSessionCommand, 'userId' | 'startedBy'>,
    engine: AgentEnginePort,
    workspace: WorkspacePath,
    handle: AgentSessionHandle,
    sessionId: SessionId,
  ): Promise<void> {
    // The assistant of the editor opens with nothing of the person's (plan 38, S-14).
    const nothing = startedBy?.kind === 'builder';
    if (nothing || this.mcpServers === null || !hasCapability(handle.capabilities, 'mcp')) {
      return;
    }

    const composed = await this.mcpServers.composeFor({
      userId,
      engine: engine.engine.value,
      workspace,
    });
    await controlOf(engine.engine, handle, 'setMcpServers')(composed);

    if (composed.length === 0) {
      return;
    }

    try {
      const servers = await controlOf(engine.engine, handle, 'mcpServers')();
      this.broadcaster.publish(sessionId, {
        type: 'session.mcpStatusChanged',
        payload: { servers },
      });
    } catch {
      // Already logged by the engine's own adapter (`askControl`) — nothing more to do here than
      // leave the indicator to the client's own fallback read.
    }
  }

  /** What the session opens with: the owner's configuration, or the client's choice alone. */
  private configured(
    command: StartSessionCommand,
    workspace: WorkspacePath,
    engine: string,
  ): Promise<SessionConfiguration> {
    return this.configuration === null
      ? Promise.resolve(asChosen(command))
      : this.configuration.configurationFor({
          userId: command.userId,
          engine,
          workspace,
          client: {
            model: command.model,
            permissionMode: command.permissionMode,
            effort: command.effort ?? null,
          },
          models: this.models?.latestFor(workspace.value) ?? null,
        });
  }

  /**
   * The baseline a resume **in place** continues counting from (plan 16, D-02): the one the last
   * recorded turn of the conversation left. A fresh conversation needs none, and a fork has none of
   * its own — its first turn says its cost is unknown.
   */
  private async usageBaselineOf(
    conversation: SessionConversation,
  ): Promise<Readonly<Record<string, unknown>> | null> {
    const inPlace =
      conversation.resumedFrom !== null && conversation.resumedFrom.equals(conversation.ref);

    return this.usage === null || !inPlace ? null : this.usage.baselineOf(conversation.ref);
  }

  /**
   * Hands over what a turn used and cost, with whose session it was and where. Fire-and-forget: the
   * recorder never rejects (its own contract, S-25) — usage is not what keeps a session alive.
   */
  private recordUsage(
    session: Session,
    conversation: SessionConversation,
    usage: EngineTurnUsage,
  ): void {
    // What the turn gave back against the session's schema rides on its fact (plan 32, D-25).
    this.facts?.turnUsed(session, usage);
    if (this.usage === null) {
      return;
    }

    void this.usage.record({
      ...countedOf(usage),
      userId: session.ownerId.value,
      sessionId: session.id.value,
      engine: conversation.ref.engine.value,
      conversationId: conversation.ref.id,
      workspacePath: session.workspace.value,
      completedAt: this.clock.now(),
      engineBaseline: usage.baseline,
    });
  }

  /** The engine mints the id of a new conversation, recorded as ours before anything is spawned. */
  private async recordOrigin(engine: AgentEnginePort, session: Session): Promise<ConversationRef> {
    const conversation = engine.newConversation();

    await this.provenance.origins.record({
      conversation,
      sessionId: session.id,
      openedBy: session.ownerId,
      workspace: session.workspace,
      openedAt: session.openedAt,
      startedBy: session.startedBy,
    });

    return conversation;
  }

  /**
   * Moves the machine, publishes the event, and announces the status when it actually changed.
   *
   * The status is derived here and published as its own event rather than being attached to every
   * event: a client that only ever sees deltas still learns that the session went from `thinking`
   * to `waitingPermission`, which is the transition it cannot afford to miss.
   */
  private onEvent(session: Session, event: SessionEvent): void {
    // The agent saying anything is activity: the idle clock counts from the last of it (D-02).
    session.recordActivity(this.clock.now());

    const moved = observedStatus(session, event.type);

    this.broadcaster.publish(session.id, event);
    this.facts?.observed(session, event);

    if (event.type === 'session.notice') {
      this.persistNotice(session, event.payload);
    }

    if (moved !== null) {
      this.broadcaster.publish(session.id, {
        type: 'session.statusChanged',
        payload: { status: moved },
      });
    }

    if (event.type === 'turn.completed') {
      this.nextPrompt(session);
    }
  }

  /**
   * Keeps [payload] outside the engine's own transcript (Plan 27, F7, D-15) — some notices (an
   * agent hook's own warning, measured) never leave any trace there at all, and without a copy of
   * our own they are gone the moment the conversation is read back cold.
   *
   * Fire-and-forget: [NoticeStore.record] never rejects (its own contract, S-116) — a database
   * hiccup writing a side copy of a notice is the store's to log and swallow, never this use case's
   * to catch, which would mean `application/` reaching for a logger of its own (the Dependency Rule).
   */
  private persistNotice(session: Session, payload: SessionNoticePayload): void {
    if (this.notices === null) {
      return;
    }

    const conversation = this.registry.conversationOf(session.id)?.ref ?? null;

    if (conversation === null) {
      return;
    }

    // No `.catch` here: the port's own contract is that `record` never rejects (its implementation
    // logs and swallows its own failure — `application/` never reaches for a logger, the
    // Dependency Rule) — the same trust this file already puts in every other port it calls.
    void this.notices.record(conversation, payload);
  }

  /**
   * The turn ended: the next prompt of the queue goes to the agent as a turn of its own, and everybody
   * watching is told it left the queue (plan 08, D-14, S-160).
   */
  private nextPrompt(session: Session): void {
    const next = session.prompts.turnEnded();
    const live = next === null ? null : this.registry.find(session.id);

    if (next === null || live === null) {
      return;
    }

    this.broadcaster.publish(session.id, {
      type: 'prompt.dequeued',
      payload: { queueId: next.queueId, reason: 'started' },
    });
    handOverPrompt(live, this.broadcaster, next);
  }

  /** The engine a live session runs on — the default, for one already gone from the registry. */
  private engineOf(session: Session): string {
    const conversation = this.registry.conversationOf(session.id);
    return (conversation?.ref.engine ?? this.engines.default.engine).value;
  }

  /** The stream ended, for whatever reason. The entry goes, and everybody watching is told. */
  private onClosed(session: Session, reason: SessionCloseReason): void {
    const wasClosed = session.isClosed;
    const engine = this.engineOf(session);
    this.facts?.closed(session, session.closeReason ?? reason);

    session.close(reason);
    this.registry.remove(session.id);

    // A session closed by the `close` use case has already been announced; announcing it twice
    // would put two terminal events in the replay buffer and make the UI choose between them.
    if (wasClosed) {
      return;
    }

    // A crash is reported as a failure of its own before the terminal event: `session.closed`
    // says the session is over, and `AGENT_UNAVAILABLE` says whose fault that was. Without it a
    // subprocess that died looks exactly like a turn that finished.
    if (reason === 'failed') {
      this.broadcaster.publishError(
        session.id,
        new AgentUnavailableError(engine, session.id.value),
      );
    }

    this.broadcaster.publish(session.id, {
      type: 'session.closed',
      payload: { sessionId: session.id.value, reason: session.closeReason ?? reason },
    });
  }
}

/** A live session, as the answer to a resume that found it already running. */
function joined(live: LiveSession): StartedSession {
  return {
    session: live.session,
    conversation: live.conversation,
    capabilities: live.handle.capabilities,
    joined: true,
    applied: { effort: null, outputStyle: null, defaultsFrom: 'installation' },
  };
}

/** What a turn used and cost, without what it gave back — the usage keeps counts, never output. */
function countedOf(usage: EngineTurnUsage): Omit<EngineTurnUsage, 'structured' | 'outputInvalid'> {
  return {
    turnId: usage.turnId,
    durationMs: usage.durationMs,
    durationApiMs: usage.durationApiMs,
    numTurns: usage.numTurns,
    outcome: usage.outcome,
    cost: usage.cost,
    costBasis: usage.costBasis,
    models: usage.models,
    baseline: usage.baseline,
  };
}

/** What `session.started` says of the configuration a session opened with. */
function appliedOf(applied: SessionConfiguration): StartedSession['applied'] {
  return {
    effort: applied.effort,
    outputStyle: applied.outputStyle,
    defaultsFrom: applied.defaultsFrom,
  };
}
