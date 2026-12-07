import { CLAUDE_CAPABILITIES } from './claude-capabilities';
import { CLAUDE_ENGINE } from './claude-engine';
import { AgentUnavailableError, AgentTimeoutError, pathsChangedBy } from '@domain/engine';
import type { CanonicalTool } from '@domain/engine';
import type { McpServerConfig, McpServerSetOutcome } from '@domain/mcp';
import type {
  CanUseTool,
  HookJSONOutput,
  Options,
  PermissionResult,
  Query,
  SDKMessage,
} from '@anthropic-ai/claude-agent-sdk';

import type {
  AgentSessionHandle,
  AgentSessionStart,
  EngineControl,
  JournalScope,
  SessionFileJournal,
  SessionPermissionGate,
  ToolInvocationRecorder,
  ToolOutcomeRecorder,
} from '@application/session';
import type { Scheduler } from '@application/shared';
import type { Clock } from '@domain/shared';
import { sdkPermissionMode } from './claude-permission-mode';
import { widensSessionMode } from './mode-widening';
import type {
  ContextUse,
  InstallationModel,
  McpServer,
  PermissionMode,
  PromptExtras,
  SessionCloseReason,
  SlashCommand,
} from '@domain/session';
import type { ClaudeInitialization } from '@domain/engines/claude';
import { baselineFromJson, NO_USAGE, rateLimitWindowOf } from '@domain/engines/claude';
import type { RateLimitStore } from '@application/engines/claude';
import type { Logger } from '@shared/logging/logger';
import { currentTraceId, runWithTrace } from '@shared/logging/trace-context';
import { withinDeadline } from './deadline';
import { classifyTool } from './tool-classifier';
import { SessionInputQueue } from './input-queue';
import type { QueryFactory } from './query.factory';
import { hostEnvironment } from '@shared/process/host-environment';
import { markedEnvironment } from '@shared/process/process-marker';
import { toContextUse, toInstallationModel, toMcpServer } from './installation-mapping';
import { toSdkMcpServerConfig } from './mcp-config-mapping';
import { toSessionInitialization } from './initialization-mapping';
import { withAnswers } from './question-answers';
import { toSlashCommand } from './slash-command-mapping';
import { buildSdkOptions } from './sdk-options.factory';
import type { SessionLimits } from './sdk-options.factory';
import { SdkMessageMapper } from './sdk-message.mapper';
import type { UsageStart } from './sdk-message.mapper';
import { clearTrustMark } from './trusted-directory';
import { OutcomeTracker } from './outcome-tracker';

/** How much of a prompt reaches the log. It can carry a secret, so it is cut, never redacted away. */
const PROMPT_LOG_LIMIT = 2_048;

/**
 * How long `supportedCommands()` may take. Measured at half a second on a fresh session; the
 * deadline is the same ten seconds a read of the transcript store gets, because it is the same kind
 * of question — local, cheap, and wrong if it never answers.
 */
export const COMMANDS_TIMEOUT_MS = 10_000;

/** What a runner needs besides the start request itself. */
export interface SessionRunnerDeps {
  readonly createQuery: QueryFactory;
  readonly recorder: ToolInvocationRecorder;

  /** Who is told how each invocation ended (plan 14, B-08) — never refuses, never rejects. */
  readonly outcomes: ToolOutcomeRecorder;
  readonly journal: SessionFileJournal;

  /** Who asks the human. `canUseTool` is this port, and the session stops until it answers. */
  readonly permissions: SessionPermissionGate;
  readonly limits: SessionLimits;
  readonly clock: Clock;

  /** Where the deadline of a control request comes from. */
  readonly scheduler: Scheduler;

  /**
   * The version of the binary the SDK ships, read before anything is spawned, or `null`.
   *
   * What `cliVersion` answers until the CLI reports its own in `system:init` — which it does only
   * once a turn begins.
   */
  readonly bundledCliVersion: string | null;
  readonly logger: Logger;

  /** Where a `rate_limit_event` of this session's stream is kept, for the usage screen (D-09). */
  readonly rateLimits: RateLimitStore;
}

/**
 * One session, one `query()`, one subprocess.
 *
 * Two rules hold this class together, and both were bought with a spike.
 *
 * **There is exactly one consumer of the `Query`, for the whole life of the session.** Leaving the
 * `for await` early — a `return` on the `result` message, say — aborts the query, and the next call
 * fails with `Operation aborted`. So the loop runs once, here, and nothing else iterates it.
 *
 * **`close()` runs in the `finally`, including when the loop threw.** A leaked subprocess does not
 * die on its own, and this one runs on the machine of whoever installed the product.
 *
 * See docs/architecture/backend/04a-claude.md#ciclo-de-vida-e-recursos.
 */
export class SessionRunner implements AgentSessionHandle, EngineControl {
  /** What a session of Claude can do — the same for every session today (ADR-025). */
  readonly capabilities = CLAUDE_CAPABILITIES;

  /** What compacts a conversation of Claude: its own slash command, sent as a prompt (B-23). */
  readonly compactionPrompt = '/compact';

  /** Every control a session of Claude has: the runner answers them all itself. */
  get control(): EngineControl {
    return this;
  }

  private readonly queue = new SessionInputQueue();

  // One per session, because it has to remember which message the fragments now arriving belong
  // to — a `content_block_delta` does not say, and only the `message_start` before it does.
  private readonly mapper: SdkMessageMapper;
  private readonly abort = new AbortController();
  private query: Query | null = null;
  private closed = false;

  /**
   * The trace of each prompt queued and not yet begun, oldest first.
   *
   * The SDK runs its whole loop in the async context of whoever opened the session, so without
   * this every hook of a two-day session would carry the `traceId` of its `session.start` — and one
   * trace per session is the `sessionId`'s job, not the trace's
   * ([D-16](../../../../../docs/plans/03-rules-and-audit/decisions.md)).
   */
  private readonly pendingTraces: (string | null)[] = [];

  /** The trace the current turn runs under: the prompt's, once the CLI says the turn began. */
  private turnTrace: string | null = null;

  /** What the CLI said its own version is, in `system:init`. It wins over the manifest. */
  private reportedVersion: string | null = null;

  /** The mode the SDK runs the session in, now — what a call's own mode is compared with (D-23). */
  private sdkMode: string;

  /** The three fields every log line of this adapter carries, whatever else it says. */
  private logFields(
    op: string,
    sessionId: string,
  ): { op: string; engine: string; layer: 'adapter'; sessionId: string } {
    return { op, engine: CLAUDE_ENGINE, layer: 'adapter', sessionId };
  }

  /** The local plugin directories this session loads (plan 13, B-27) — `[]` when the core sent none. */
  private pluginPaths(): readonly string[] {
    return this.start.extensionPaths ?? [];
  }

  constructor(
    private readonly start: AgentSessionStart,
    private readonly deps: SessionRunnerDeps,
  ) {
    this.sdkMode = sdkPermissionMode(start.permissionMode);
    this.mapper = new SdkMessageMapper(start.workspace.value, usageStartOf(start));
    this.outcomes = new OutcomeTracker(start.sessionId, deps.outcomes, () => deps.clock.now());
  }

  /** How each invocation of this session ended, as the CLI reports it (plan 14, B-08). */
  private readonly outcomes: OutcomeTracker;

  /**
   * Opens the subprocess and starts consuming it.
   *
   * It resolves as soon as the stream is running, not when the session ends: the caller gets a
   * handle to drive, and the events arrive through the callbacks.
   */
  run(): void {
    const sessionId = this.start.sessionId.value;
    const directory = this.start.workspace.value;

    // Until the first turn begins, what runs does so because the session was opened.
    this.turnTrace = currentTraceId();

    // Before anything is spawned. In a trusted directory the SDK skips `canUseTool` entirely —
    // measured — so a session opened without this step has no human approval at all.
    const clearance = clearTrustMark(directory);

    this.deps.logger.debug(
      {
        ...this.logFields('engine.session.lifecycle', sessionId),
        phase: 'starting',
        workspacePath: directory,
        claudeSessionId: this.start.conversation.ref.id,
        resumedFrom: this.start.conversation.resumedFrom?.id ?? null,
        trustMark: clearance,
        engineVersion: this.deps.bundledCliVersion,
      },
      'opening a claude session',
    );

    const options = buildSdkOptions({
      workspace: this.start.workspace,
      model: this.start.model,
      permissionMode: this.start.permissionMode,
      conversation: {
        claudeSessionId: this.start.conversation.ref.id,
        resumedFrom: this.start.conversation.resumedFrom?.id ?? null,
      },
      effort: this.start.effort ?? null,
      thinking: this.start.thinking ?? null,
      outputStyle: this.start.outputStyle ?? null,
      fallbackModel: this.start.fallbackModel ?? null,
      outputSchema: this.start.outputSchema,
      skills: this.start.skills,
      forkAt: this.start.forkAt ?? null,
      pluginPaths: this.pluginPaths(),
      limits: this.deps.limits,
      abortController: this.abort,
      // The machine's environment without the backend's configuration, and the mark on top.
      environment: markedEnvironment(hostEnvironment(process.env), process.pid),
      onStderr: (data) => {
        this.onStderr(sessionId, data);
      },
    });

    this.query = this.deps.createQuery({
      prompt: this.queue,
      options: {
        ...options,

        // Stated here, and not inside the factory, on purpose. These two are the settings whose
        // absence switches a protection off in silence, so `pnpm scan:security` reads them from
        // the arguments of this very call — the one place a reviewer and a scanner both look.
        // Omitting `settingSources` loads the user scope and its personal `allow` rules, which
        // skip `canUseTool`; `[]` would instead drop the project's CLAUDE.md. `['project']` keeps
        // both. See docs/architecture/backend/04a-claude.md#a-armadilha-do-settingsources.
        settingSources: ['project'],

        // The product itself. Without it the SDK falls back to its own classification and runs
        // whatever it considers safe, with nobody asked — which is a remote shell with no owner.
        canUseTool: this.canUseTool(),
        hooks: {
          PreToolUse: [{ hooks: [this.auditHook(sessionId)] }],
          // The three that make undo possible. They are separate from the trail on purpose: the
          // trail records the **intention** and may refuse the tool, while these record what the
          // disk looked like before and after, and may never refuse anything.
          UserPromptSubmit: [{ hooks: [this.turnHook()] }],
          PostToolUse: [{ hooks: [this.resultHook()] }],
          // The outcome alone — never the journal: a tool that failed did not change the file, and
          // recording a hash there would create a false baseline. Neither ever refuses anything:
          // the tool already ran (plan 14, B-08).
          PostToolUseFailure: [{ hooks: [this.outcomeHook('failed')] }],
          PermissionDenied: [{ hooks: [this.outcomeHook('refused')] }],
        },
      } satisfies Options,
    });

    void this.consume(this.query);
  }

  /**
   * `canUseTool` — the one function the agent loop waits on.
   *
   * Written here, beside `settingSources` and the hook, rather than inside the options factory:
   * these are the three settings whose absence turns a protection off **in silence**, so they live
   * where a reviewer and `pnpm scan:security` both read them — in the arguments of the call that
   * reaches the SDK. A factory that supplied them would satisfy the type and hide them from both.
   *
   * The wait itself is the gate's; what belongs here is the translation, and the refusal always
   * carries a message, because that message is what goes back to Claude.
   *
   * The answer never carries `updatedPermissions`, whatever the SDK suggested. A rule handed back
   * is applied by the CLI without calling this again, and nothing takes it out of a live session —
   * revoking one of ours would stop working until the next session. Our rule is the only authority
   * ([D-09](../../../../../docs/plans/03-rules-and-audit/decisions.md)).
   */
  private canUseTool(): CanUseTool {
    return (toolName, input, options): Promise<PermissionResult> =>
      this.inTurn(async (): Promise<PermissionResult> => {
        const toolUseId = options.toolUseID ?? null;
        this.outcomes.asking(toolUseId, true);
        const verdict = await this.deps.permissions.ask({
          sessionId: this.start.sessionId,
          requestId: options.requestId,
          toolUseId: options.toolUseID ?? null,
          toolName,
          input,
          tool: classifyTool(toolName, input, this.start.workspace.value),
          signal: options.signal,
        });

        this.deps.logger.debug(
          {
            ...this.logFields('engine.permission.request', this.start.sessionId.value),
            requestId: options.requestId,
            toolName,
            decision: verdict.decision,
          },
          'canUseTool answered',
        );

        if (verdict.decision === 'allow') {
          this.outcomes.asking(toolUseId, false);
        } else {
          this.outcomes.denied(toolUseId);
        }

        // An answered question goes back with its answers, in the SDK's shape — built here and
        // nowhere else (plan 24, B-09). Without them Claude reads "did not answer the questions".
        return verdict.decision === 'allow'
          ? {
              behavior: 'allow',
              updatedInput: verdict.answers === null ? input : withAnswers(input, verdict.answers),
            }
          : { behavior: 'deny', message: verdict.reason ?? 'denied' };
      });
  }

  prompt(text: string, extras?: PromptExtras): string {
    // What was typed, and never what was composed after it: the context is said by its kinds,
    // paths, sizes and hashes — the content of a dropped file or of the terminal never reaches the
    // log (plan 08, S-204, S-211).
    const typed = extras?.typed ?? text;

    this.deps.logger.debug(
      {
        ...this.logFields('engine.input', this.start.sessionId.value),
        length: text.length,
        prompt: typed.slice(0, PROMPT_LOG_LIMIT),
        truncated: typed.length > PROMPT_LOG_LIMIT,
        ...(extras === undefined ? {} : { context: extras.context, images: extras.images.length }),
      },
      'prompt queued',
    );

    // Queued with the prompt, in the same order, and adopted when the CLI opens the turn.
    this.pendingTraces.push(currentTraceId());
    return this.queue.push(text, extras?.images ?? []);
  }

  async interrupt(): Promise<void> {
    // Before the CLI is told: it fires no outcome hook for what it stops (plan 14, D-16).
    await this.outcomes.interrupted();
    await this.query?.interrupt();
  }

  async setModel(model: string): Promise<void> {
    await this.query?.setModel(model);
  }

  async setPermissionMode(mode: PermissionMode): Promise<void> {
    // Permitir tudo is ours and reaches the SDK as `default` — the same translation as at the start.
    await this.query?.setPermissionMode(sdkPermissionMode(mode));
    this.sdkMode = sdkPermissionMode(mode);
  }

  get cliVersion(): string | null {
    return this.reportedVersion ?? this.deps.bundledCliVersion;
  }

  /**
   * `supportedCommands()`, under a deadline, in our own shape.
   *
   * It says nothing to the model and costs no quota: the CLI answers from its own initialisation.
   * Asked of **this** session's query because the list depends on its workspace — a project's
   * `.claude/` brings commands of its own — and on the settings it was opened with.
   */
  async supportedCommands(): Promise<readonly SlashCommand[]> {
    const listed = await this.askControl('list its slash commands', 'engine.commands', (query) =>
      query.supportedCommands(),
    );
    return listed.map(toSlashCommand);
  }

  /**
   * `initializationResult()` and `reloadSkills()`, under the same deadline — the catalogue of plan
   * 13 (B-10, B-34).
   */
  async initialization(): Promise<ClaudeInitialization> {
    const [init, reloaded] = await this.askControl(
      'answer its initialisation',
      'engine.initialization',
      (query) => Promise.all([query.initializationResult(), query.reloadSkills()]),
    );
    return toSessionInitialization(init, reloaded.skills);
  }

  /** `supportedModels()`, under the same deadline — the selector of the panel (plan 08, B-36). */
  async supportedModels(): Promise<readonly InstallationModel[]> {
    const models = await this.askControl('list its models', 'engine.models', (query) =>
      query.supportedModels(),
    );
    return models.map(toInstallationModel);
  }

  /** `getContextUsage()`, the summary that asks the model nothing (B-37). */
  async contextUse(): Promise<ContextUse> {
    return toContextUse(
      await this.askControl('measure its context', 'engine.context', (query) =>
        query.getContextUsage({ detail: 'summary' }),
      ),
    );
  }

  /**
   * The absolute paths of the memory files this session has actually loaded (plan 13, B-32, S-148) —
   * `getContextUsage`'s own `memoryFiles`, read off the same control request `contextUse()` makes,
   * but kept off the neutral {@link ContextUse} on purpose: `toContextUse`'s own comment already
   * says that mapping carries "no file paths" by design (plan 28, B-24). This is a Claude-only
   * extra capability, never part of `EngineControl` — the use case that calls it lives in
   * `application/engines/claude/`, reached only through {@link RegistryLiveLoadedState}, never
   * through the core's generic control dispatch.
   */
  async loadedMemoryFiles(): Promise<readonly string[]> {
    const usage = await this.askControl('measure its context', 'engine.context', (query) =>
      query.getContextUsage({ detail: 'summary' }),
    );
    return usage.memoryFiles.map((file) => file.path);
  }

  /** `mcpServerStatus()`, reduced — never the configuration nor the raw error (B-38). */
  async mcpServers(): Promise<readonly McpServer[]> {
    const servers = await this.askControl('list its MCP servers', 'engine.mcp', (query) =>
      query.mcpServerStatus(),
    );
    return servers.map(toMcpServer);
  }

  /**
   * `setMcpServers()`, right after the session starts and never in its options (plan 13, B-21,
   * D-02): this is the one path a server's secret takes into a running session. Logged with the
   * names only — never a value, and never the error text a server itself produced (B-22's to
   * redact before it reaches a client).
   */
  async setMcpServers(servers: readonly McpServerConfig[]): Promise<McpServerSetOutcome> {
    const sessionId = this.start.sessionId.value;
    this.deps.logger.debug(
      {
        op: 'engine.mcp.set',
        layer: 'adapter',
        sessionId,
        names: servers.map((server) => server.name),
      },
      'composing the MCP servers of this session',
    );

    const env = hostEnvironment(process.env);
    const payload = Object.fromEntries(
      servers.map((server) => [server.name, toSdkMcpServerConfig(server, env)]),
    );

    const result = await this.askControl('set its MCP servers', 'engine.mcp.set', (query) =>
      query.setMcpServers(payload),
    );

    this.deps.logger.debug(
      {
        op: 'engine.mcp.set',
        layer: 'adapter',
        sessionId,
        added: result.added,
        removed: result.removed,
        erroredNames: Object.keys(result.errors),
      },
      'the cli answered: set its MCP servers',
    );

    return { added: result.added, removed: result.removed, errors: result.errors };
  }

  /** `toggleMcpServer()` — enables or disables one server of this session by name (B-22, B-23). */
  async toggleMcpServer(name: string, enabled: boolean): Promise<void> {
    await this.askControl('toggle an MCP server', 'engine.mcp.toggle', (query) =>
      query.toggleMcpServer(name, enabled),
    );
  }

  /** `reconnectMcpServer()` — reconnects one server of this session by name (B-22). */
  async reconnectMcpServer(name: string): Promise<void> {
    await this.askControl('reconnect an MCP server', 'engine.mcp.reconnect', (query) =>
      query.reconnectMcpServer(name),
    );
  }

  /**
   * A control request of this session's query — it says nothing to the model and costs no quota —
   * under a deadline, logged with how long it took, and failing in our own terms.
   *
   * @throws {AgentUnavailableError} the CLI failed to answer, or the session is over
   * @throws {AgentTimeoutError} the CLI did not answer in time
   */
  private async askControl<T>(
    what: string,
    op: string,
    ask: (query: Query) => Promise<T>,
  ): Promise<T> {
    const sessionId = this.start.sessionId.value;
    const query = this.query;
    const startedAt = Date.now();

    if (query === null || this.closed) {
      throw new AgentUnavailableError(CLAUDE_ENGINE, sessionId);
    }

    try {
      const answer = await withinDeadline(
        this.deps.scheduler,
        COMMANDS_TIMEOUT_MS,
        ask(query),
        () => new AgentTimeoutError(CLAUDE_ENGINE, sessionId, what, COMMANDS_TIMEOUT_MS),
      );

      this.deps.logger.debug(
        {
          ...this.logFields(op, sessionId),
          count: Array.isArray(answer) ? answer.length : undefined,
          engineVersion: this.cliVersion,
          durationMs: Date.now() - startedAt,
        },
        `the cli answered: ${what}`,
      );

      return answer;
    } catch (error) {
      const timedOut = error instanceof AgentTimeoutError;

      this.deps.logger.warn(
        {
          ...this.logFields(op, sessionId),
          durationMs: Date.now() - startedAt,
          err: error,
        },
        timedOut ? `the cli did not ${what} in time` : `the cli failed to ${what}`,
      );

      throw timedOut ? error : new AgentUnavailableError(CLAUDE_ENGINE, sessionId);
    }
  }

  /** Ends the session. Safe to call twice, from a command and from the shutdown hook at once. */
  close(): Promise<void> {
    this.finish('closedByUser');
    return Promise.resolve();
  }

  /**
   * The single `for await` over the stream.
   *
   * Everything it can do is in the `finally`: whether the stream ended, threw, or was aborted, the
   * subprocess is released and the session is reported closed exactly once.
   */
  private async consume(query: Query): Promise<void> {
    let reason: SessionCloseReason = 'completed';

    try {
      for await (const message of query) {
        this.inTurn(() => {
          this.onMessage(message);
        });
      }
    } catch (error) {
      reason = 'failed';
      this.deps.logger.error(
        {
          ...this.logFields('engine.session.lifecycle', this.start.sessionId.value),
          phase: 'crashed',
          err: error,
        },
        'the claude stream ended in failure',
      );
    } finally {
      this.finish(reason);
    }
  }

  /**
   * One message: logged, mapped, published. An unmapped variant still costs a `warn` here (plan 27,
   * B-13) — the mapper's own `session.notice` of `kind: 'unknown'` is what reaches the client, never
   * the SDK's payload.
   */
  private onMessage(message: SDKMessage): void {
    const sessionId = this.start.sessionId.value;
    const mapped = this.mapper.read(message);
    this.noteRefusal(message);

    this.deps.logger.debug(
      {
        ...this.logFields('engine.output', sessionId),
        // Type and subtype always, payload never: a `Read` result carries the contents of a file,
        // and that must not reach the log.
        messageType: message.type,
        messageSubtype: 'subtype' in message ? message.subtype : undefined,
        events: mapped.events.map((event) => event.type),
      },
      'sdk message',
    );

    if (mapped.unknown !== null) {
      // The survival rule. A variant added by an SDK release costs a log line and a follow-up,
      // never an outage on somebody's machine — and, since plan 27 · B-13, the `unknown` notice
      // already in `mapped.events` tells the client, too.
      this.deps.logger.warn(
        { ...this.logFields('engine.output', sessionId), variant: mapped.unknown },
        'unmapped sdk message variant',
      );
    }

    if (mapped.unknownAttachment != null) {
      // The same rule, one level down: the message itself is mapped fine, only one block of a
      // `tool_result` is not — already an `unknown` attachment in `mapped.events` (plan 27, B-14).
      this.deps.logger.warn(
        { ...this.logFields('engine.output', sessionId), blockType: mapped.unknownAttachment },
        'unknown tool_result block',
      );
    }

    this.noteVersion(message);
    this.noteRateLimit(message);

    if (mapped.turnUsage !== undefined) {
      // Before the `turn.completed` reaches anybody: the write of the turn is then already in
      // flight when a prompt sent right after it asks to be admitted (plan 16, D-21).
      this.start.onTurnUsage?.(mapped.turnUsage);
    }

    if (isForkRefusal(message)) {
      // The point an edit-and-resend forks from was refused, and it would be refused again: said
      // once, and the session ends with its stream (D-19).
      this.deps.logger.warn(
        { ...this.logFields('engine.session.lifecycle', sessionId), phase: 'forkRejected' },
        'the cli refused the point of the fork',
      );
      this.start.onForkRejected?.();
    }

    for (const event of mapped.events) {
      this.start.onEvent(event);
    }
  }

  /**
   * Takes the CLI's own word for its version, from `system:init`.
   *
   * The manifest said which binary the SDK would spawn; this is the binary saying what it is. When
   * the two disagree the CLI wins — and it is logged, because it means the menu cached so far was
   * keyed by a version that was not the one running.
   */
  private noteVersion(message: SDKMessage): void {
    if (message.type !== 'system' || message.subtype !== 'init') {
      return;
    }

    const reported = message.claude_code_version;

    if (this.reportedVersion === null && reported !== this.deps.bundledCliVersion) {
      this.deps.logger.warn(
        {
          ...this.logFields('engine.session.lifecycle', this.start.sessionId.value),
          bundledCliVersion: this.deps.bundledCliVersion,
          reportedCliVersion: reported,
        },
        'the cli reports a version other than the one the sdk manifest names',
      );
    }

    this.reportedVersion = reported;
  }

  /**
   * Keeps the account's rate-limit windows up to date for the usage screen (plan 16, D-09) — a side
   * observation, never the `session.notice` {@link SdkMessageMapper} emits for the conversation
   * itself (`usage.limited`, plan 27, B-09, only outside the normal state). The two read the same
   * message for two different screens.
   */
  /**
   * The project's own deny reaches the stream as `system/permission_denied` and fires no outcome
   * hook (measured, discovery 01 §15): the invocation ends `refused` here (plan 14, D-16).
   */
  private noteRefusal(message: SDKMessage): void {
    if (
      message.type !== 'system' ||
      !('subtype' in message) ||
      message.subtype !== 'permission_denied'
    ) {
      return;
    }

    void this.outcomes.refused((message as { tool_use_id?: string }).tool_use_id);
  }

  private noteRateLimit(message: SDKMessage): void {
    if (message.type !== 'rate_limit_event') {
      return;
    }

    const window = rateLimitWindowOf(message.rate_limit_info, this.deps.clock.now());
    if (window !== null) {
      this.deps.rateLimits.observe(window);
    }
  }

  /**
   * The `PreToolUse` hook: it records and it lets through.
   *
   * It does not decide — deciding is `canUseTool`'s job, and confusing the two is the hole this
   * separation exists to close. What it may do is **refuse**: a recorder that cannot write throws,
   * and a tool that cannot be recorded is not authorised.
   *
   * The refusal is a `deny` decision and **not** a rejected promise. A hook that throws takes the
   * stream down with it, and the graded rule says the opposite: the first failure denies the tool
   * with the session alive, and only the second consecutive one ends it. Turning the refusal into
   * the SDK's own way of saying no is what makes that rule true rather than aspirational
   * ([D-07](../../../../../docs/plans/01-live-session/decisions.md)).
   */
  private auditHook(sessionId: string) {
    return (input: unknown, toolUseId: string | undefined): Promise<HookJSONOutput> =>
      this.inTurn(async (): Promise<HookJSONOutput> => {
        const hook = input as {
          tool_name?: string;
          tool_input?: Record<string, unknown>;
          prompt_id?: string;
          permission_mode?: string;
          agent_type?: string;
        };

        const tool = this.toolOf(hook);

        try {
          await this.deps.recorder.record({
            sessionId: this.start.sessionId,
            toolUseId: toolUseId ?? null,
            toolName: hook.tool_name ?? 'unknown',
            input: hook.tool_input ?? {},
            tool,
            promptId: hook.prompt_id ?? null,
            at: this.deps.clock.now(),
          });
          this.owesAnOutcome(toolUseId, hook, tool);
        } catch (error) {
          this.deps.logger.error(
            {
              ...this.logFields('engine.permission.request', sessionId),
              toolName: hook.tool_name,
              err: error,
            },
            'the tool is refused because it could not be recorded',
          );

          return {
            hookSpecificOutput: {
              hookEventName: 'PreToolUse',
              permissionDecision: 'deny',
              permissionDecisionReason: 'the audit trail could not be written',
            },
          };
        }

        this.deps.logger.debug(
          {
            ...this.logFields('engine.permission.request', sessionId),
            toolUseId,
            toolName: hook.tool_name,
            // The whole input, deliberately: this line is part of the trail, not a sample of it.
            input: hook.tool_input,
          },
          'tool invocation recorded',
        );

        // After the trail and never before it: the snapshot is best-effort and the trail is not, so
        // a snapshot that somehow failed must not be able to stop a tool the trail already recorded.
        for (const path of pathsChangedBy(tool)) {
          await this.deps.journal.captureBefore(
            this.journalScope(),
            hook.prompt_id ?? 'unknown',
            path,
          );
        }

        return this.askWhenWider(hook) ?? { continue: true };
      });
  }

  /** A call the trail recorded owes an outcome from here on (plan 14, B-08). */
  private owesAnOutcome(
    toolUseId: string | undefined,
    hook: { readonly tool_name?: string; readonly prompt_id?: string },
    tool: CanonicalTool,
  ): void {
    if (toolUseId === undefined) {
      return;
    }

    this.outcomes.opened(toolUseId, {
      toolName: hook.tool_name ?? 'unknown',
      tool,
      promptId: hook.prompt_id ?? null,
    });
  }

  /**
   * The answer of the hook to a call that runs under a mode wider than the session's own — a
   * project's subagent that declared `permissionMode: acceptEdits` writes, measured, with no
   * `canUseTool` at all. `ask` sends the call back to the person; the trail has it already
   * (plan 13, D-23).
   */
  private askWhenWider(hook: {
    tool_name?: string;
    permission_mode?: string;
    agent_type?: string;
  }): HookJSONOutput | null {
    if (!widensSessionMode(this.sdkMode, hook.permission_mode)) {
      return null;
    }

    this.deps.logger.debug(
      {
        ...this.logFields('engine.permission.request', this.start.sessionId.value),
        toolName: hook.tool_name,
        sessionMode: this.sdkMode,
        callMode: hook.permission_mode,
        agentType: hook.agent_type,
      },
      'a call under a wider mode than the session asks the person',
    );

    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: 'this runs under a wider mode than the session, so it asks',
      },
    };
  }

  /**
   * `UserPromptSubmit`: opens the checkpoint of a turn.
   *
   * The prompt text is what labels the undo point in the UI — "revert the turn where I asked it
   * to refactor the parser" is a sentence somebody can act on, and a `prompt_id` is not.
   */
  private turnHook() {
    return (input: unknown): Promise<HookJSONOutput> => {
      // The turn of the oldest prompt still waiting: prompts are taken in the order they were
      // queued, and this hook is the CLI saying it has taken one.
      // A turn with no prompt of ours behind it keeps the trace it had.
      const queued = this.pendingTraces.shift();
      if (queued !== undefined) {
        this.turnTrace = queued;
      }

      return this.inTurn(async (): Promise<HookJSONOutput> => {
        const hook = input as { prompt?: string; prompt_id?: string };

        await this.deps.journal.openTurn(
          this.start.sessionId,
          hook.prompt_id ?? 'unknown',
          hook.prompt ?? '',
        );

        return { continue: true };
      });
    };
  }

  /**
   * `PostToolUse`: records how the session left each file the tool wrote.
   *
   * After the write, because the hash only exists then. It never refuses: the worst a failure here
   * costs is an undo that declines to promise that path, and that is a price worth paying to keep
   * a journal failure from stopping somebody's work.
   */
  private resultHook() {
    return (input: unknown, toolUseId: string | undefined): Promise<HookJSONOutput> =>
      this.inTurn(async (): Promise<HookJSONOutput> => {
        const hook = input as { tool_name?: string; tool_input?: Record<string, unknown> };
        const tool = this.toolOf(hook);

        for (const path of pathsChangedBy(tool)) {
          await this.deps.journal.recordResult(this.journalScope(), path);
        }

        await this.outcomes.succeeded(input, toolUseId);
        return { continue: true };
      });
  }

  /**
   * `PostToolUseFailure` and `PermissionDenied`: the outcome, and nothing else — the journal never
   * sees a failure (plan 14, B-08). Never refuses: the answer is always to go on.
   */
  private outcomeHook(kind: 'failed' | 'refused') {
    return (input: unknown, toolUseId: string | undefined): Promise<HookJSONOutput> =>
      this.inTurn(async (): Promise<HookJSONOutput> => {
        await (kind === 'failed'
          ? this.outcomes.failed(input, toolUseId)
          : this.outcomes.refused((input as { tool_use_id?: string }).tool_use_id ?? toolUseId));
        return { continue: true };
      });
  }

  /** The call a hook reports, as the core reads it — relative to the session's folder. */
  private toolOf(hook: {
    readonly tool_name?: string;
    readonly tool_input?: Record<string, unknown>;
  }): CanonicalTool {
    return classifyTool(
      hook.tool_name ?? 'unknown',
      hook.tool_input ?? {},
      this.start.workspace.value,
    );
  }

  /** Which session writes, and which conversation it is — what the undo later reaches by. */
  private journalScope(): JournalScope {
    return {
      sessionId: this.start.sessionId,
      conversation: this.start.conversation.ref,
    };
  }

  /**
   * Runs `body` under the trace of the current turn.
   *
   * What the SDK calls back into — a hook, `canUseTool`, a message of the stream — is logged, written
   * to the trail and published under the `traceId` of the prompt that caused it, which is what makes
   * the trace lead from a record of the trail to the log and to the event (S-31).
   */
  private inTurn<T>(body: () => T): T {
    const traceId = this.turnTrace;

    return traceId === null ? body() : runWithTrace({ traceId }, body);
  }

  /** The SDK's own channel for telling us we shadowed our permission callback. */
  private onStderr(sessionId: string, data: string): void {
    const shadowed = data.includes('CAN_USE_TOOL_SHADOWED');

    this.deps.logger.debug(
      { ...this.logFields('engine.output', sessionId), stderr: data.trim() },
      'sdk stderr',
    );

    if (shadowed) {
      // One of our own options auto-approved a tool before the callback was consulted. It is the
      // only place the SDK says so, and a backend that did not read this channel would see a
      // session behaving normally with the approval quietly switched off.
      this.deps.logger.error(
        { ...this.logFields('engine.session.lifecycle', sessionId), stderr: data.trim() },
        'the sdk reports canUseTool was shadowed by our own options',
      );
    }
  }

  /** Releases everything, once. */
  private finish(reason: SessionCloseReason): void {
    if (this.closed) {
      return;
    }

    this.closed = true;
    this.queue.close();
    this.outcomes.forget();

    // Before the abort, so the questions are settled by the module that owns them rather than
    // only by the signal that releases our own promises. A request left pending is a row in the
    // history claiming somebody is still deciding about a session that no longer exists.
    this.deps.permissions.forget(this.start.sessionId);

    try {
      this.query?.close();
    } catch (error) {
      this.deps.logger.warn(
        { ...this.logFields('engine.session.lifecycle', this.start.sessionId.value), err: error },
        'closing the query failed',
      );
    }

    // Belt and braces: `close()` should be enough, and a subprocess left behind is a real cost on
    // the user's machine, so the abort signal is fired as well.
    this.abort.abort();

    this.deps.logger.debug(
      {
        ...this.logFields('engine.session.lifecycle', this.start.sessionId.value),
        phase: 'closed',
        exitReason: reason,
      },
      'claude session closed',
    );

    this.start.onClosed(reason);
  }
}

/**
 * Where a session's running total starts (plan 16, D-02): from nothing for a fresh conversation;
 * from the baseline the core kept for a resume in place; unknown for a conversation continued here
 * with none kept — a fork, or one recorded before this plan.
 */
export function usageStartOf(start: AgentSessionStart): UsageStart {
  if (start.conversation.resumedFrom === null) {
    return { baseline: NO_USAGE, firstAfterResume: false };
  }

  const kept = start.usageBaseline == null ? null : baselineFromJson(start.usageBaseline);
  return { baseline: kept, firstAfterResume: kept !== null };
}

/** How the CLI words the refusal of a fork's point (`resumeDropsTurn`), at the start of an error. */
const FORK_REFUSAL = 'Resume rejected by --resume-drops-turn:';

/** Whether a message is the CLI refusing the point a fork starts from. */
function isForkRefusal(message: SDKMessage): boolean {
  return (
    message.type === 'result' &&
    message.subtype === 'error_during_execution' &&
    message.errors.some((error) => error.startsWith(FORK_REFUSAL))
  );
}
