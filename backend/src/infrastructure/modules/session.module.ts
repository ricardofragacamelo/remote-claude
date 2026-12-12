import { Module } from '@nestjs/common';

import { NOTICE_STORE } from '@application/notice';
import {
  SESSION_FACTS,
  SessionFactRecorder,
  TURN_ADMISSION,
  USAGE_RECORDER,
} from '@application/session';
import type { SessionFacts, TurnAdmission, UsageRecorder } from '@application/session';
import { EmitterSessionFacts } from '@adapter/outbound/session/emitter-session.facts';
import { PermissionFactsListener } from '@adapter/outbound/session/permission-facts.listener';
import type { NoticeStore } from '@application/notice';
import {
  EngineRegistry,
  FOLDER_LOCATOR,
  ListLiveSessionsUseCase,
  PENDING_PERMISSIONS,
  CancelQueuedPromptUseCase,
  CompactSessionUseCase,
  CloseSessionUseCase,
  CommandCatalog,
  InspectSessionUseCase,
  ModelCatalog,
  InterruptSessionUseCase,
  ListSessionCommandsUseCase,
  ListUndoPointsUseCase,
  ListSessionChangesUseCase,
  ReadSessionChangeUseCase,
  RejectChangeUseCase,
  RestoreChangeUseCase,
  RewindFilesUseCase,
  SessionChangeMemory,
  ShowToolDiffUseCase,
  UNDO_DISK,
  UNDO_JOURNAL,
  UndoPlanner,
  PromptSessionUseCase,
  AttachmentStore,
  PromptContextResolver,
  ReadCatalogUseCase,
  ReconnectMcpServerUseCase,
  REFERENCE_INSPECTOR,
  UploadAttachmentUseCase,
  ReapIdleSessionsUseCase,
  SessionEnder,
  ShutdownSessionsUseCase,
  SESSION_BROADCASTER,
  SESSION_FILE_EVENTS,
  SESSION_FILE_JOURNAL,
  SESSION_ORIGIN_REPOSITORY,
  RESUMABLE_CONVERSATION_SOURCE,
  SESSION_PERMISSION_GATE,
  SessionRegistry,
  SetSessionModelUseCase,
  SetSessionPermissionModeUseCase,
  StartSessionUseCase,
  ToggleMcpServerUseCase,
  TOOL_INVOCATION_RECORDER,
  TOOL_OUTCOME_RECORDER,
  WORKSPACE_RESOLVER,
  SESSION_CONFIGURATION_SOURCE,
  SESSION_EXTENSION_PATHS_SOURCE,
  SESSION_MCP_SERVERS_SOURCE,
} from '@application/session';
import type {
  ChangeStores,
  ChangeWriting,
  FolderLocator,
  PendingPermissions,
  ReferenceInspector,
  UndoDisk,
  UndoJournal,
  ResumableConversationSource,
  SessionBroadcaster,
  SessionOriginRepository,
  SessionPermissionGate,
  WorkspaceResolver,
  SessionConfigurationSource,
  SessionExtensionPathsSource,
  SessionMcpServersSource,
} from '@application/session';
import { CLOCK, ID_GENERATOR, PATH_LOCK } from '@application/shared';
import type { PathLock } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { ContractCommandHandler } from '@adapter/inbound/ws/contract-command.gateway-handler';
import { SessionController } from '@adapter/inbound/http/session/session.controller';
import { SessionChangesController } from '@adapter/inbound/http/session/session-changes.controller';
import { SessionInsightController } from '@adapter/inbound/http/session/session-insight.controller';
import { LiveSessionsController } from '@adapter/inbound/http/session/live-sessions.controller';
import { CatalogController } from '@adapter/inbound/http/session/catalog.controller';
import {
  ATTACHMENT_LIMITS,
  SessionAttachmentsController,
} from '@adapter/inbound/http/session/session-attachments.controller';
import { FilesModuleReferenceInspector } from '@adapter/outbound/session/files-module-reference.inspector';
import { NodeFolderDisk } from '@adapter/outbound/filesystem/node-folder-disk';
import { ATTACHMENT_IMAGE_TYPES } from '@domain/session';
import { RegistryPendingPermissions } from '@adapter/outbound/session/registry-pending-permissions';
import { SessionRewindHandler } from '@adapter/inbound/ws/session/session-rewind.gateway-handler';
import { NodeUndoDisk } from '@adapter/outbound/checkpoint/node-undo.disk';
import { JournalUndoStore } from '@adapter/outbound/session/journal-undo.store';
import { SnapshotPurgeJob } from '../jobs/snapshot-purge.job';
import { SessionReaperJob } from '../jobs/session-reaper.job';
import {
  LogQuestionAnswered,
  RecordDecisionOnResolved,
  ReleaseAgentLoopOnResolved,
} from '@adapter/outbound/permission/permission-resolved.listeners';
import { SESSION_HANDLERS, sessionSchemas } from '@adapter/inbound/ws/session/session-commands';
import { SessionStartHandler } from '@adapter/inbound/ws/session/session-start.gateway-handler';
import { AgentSettingsModuleConfiguration } from '@adapter/outbound/session/agent-settings-module.configuration';
import { McpModuleSessionMcpServers } from '@adapter/outbound/session/mcp-module.session-mcp-servers';
import { FileSnapshotStore } from '@adapter/outbound/checkpoint/file-snapshot.store';
import { DrizzleSessionFileRepository } from '@adapter/outbound/persistence/session/drizzle-session-file.repository';
import { TranscriptModuleConversationSource } from '@adapter/outbound/session/transcript-module-conversation.source';
import { AuditToolInvocationRecorder } from '@adapter/outbound/session/audit-tool-invocation.recorder';
import { AuditToolOutcomeRecorder } from '@adapter/outbound/session/audit-tool-outcome.recorder';
import { PendingInvocations } from '@adapter/outbound/session/pending-invocations';
import { DiskSessionFileJournal } from '@adapter/outbound/session/disk-session-file.journal';
import { EmitterSessionFileEvents } from '@adapter/outbound/session/emitter-session-file.events';
import { RegistrySessionOwnership } from '@adapter/outbound/session/registry-session.ownership';
import { WorkspaceModuleResolver } from '@adapter/outbound/session/workspace-module.resolver';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { RecordAuditEventUseCase } from '@application/audit';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { EnginesController } from '@adapter/inbound/http/engines/engines.controller';
import { AgentSettingsModule } from './agent-settings.module';
import { EngineModule, engineSessionModules, engineSessionProviders } from './engines';
import { McpModule } from './mcp.module';
import { PermissionModule } from './permission.module';
import { WebsocketModule } from './websocket.module';
import { NoticeModule } from './notice.module';
import { UsageModule } from './usage.module';
import { SessionOriginModule } from './session-origin.module';
import { SessionRegistryModule } from './session-registry.module';
import { TranscriptModule } from './transcript.module';
import { WorkspaceModule } from './workspace.module';

/** The disk and the journal the diffs read, and the ceiling of what they read. */
const CHANGE_STORES = Symbol('ChangeStores');

/** What the two rejections write with: the path lock, the trail and the clock. */
const CHANGE_WRITING = Symbol('ChangeWriting');

/**
 * The `session` module: the live session of the agent, across all four layers.
 *
 * The registry is a singleton with the configured limit baked in, because "how many sessions are
 * open" is a property of the process and there is exactly one process. Every use case is built
 * with `new` in a factory — three lines each, and what keeps `application/` free of decorators.
 */
@Module({
  imports: [
    AuditModule,
    AgentSettingsModule,
    AuthModule,
    EngineModule,
    McpModule,
    NoticeModule,
    PermissionModule,
    SessionOriginModule,
    SessionRegistryModule,
    TranscriptModule,
    UsageModule,
    WorkspaceModule,
    WebsocketModule,
    ...engineSessionModules,
  ],
  controllers: [
    SessionController,
    SessionChangesController,
    SessionInsightController,
    LiveSessionsController,
    SessionAttachmentsController,
    CatalogController,
    EnginesController,
  ],
  providers: [
    { provide: SESSION_CONFIGURATION_SOURCE, useClass: AgentSettingsModuleConfiguration },
    { provide: SESSION_MCP_SERVERS_SOURCE, useClass: McpModuleSessionMcpServers },
    ...engineSessionProviders,
    PendingInvocations,
    { provide: TOOL_INVOCATION_RECORDER, useClass: AuditToolInvocationRecorder },
    { provide: TOOL_OUTCOME_RECORDER, useClass: AuditToolOutcomeRecorder },
    DrizzleSessionFileRepository,
    {
      provide: FileSnapshotStore,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        new FileSnapshotStore(config.checkpoints.directory, {
          maxFileBytes: config.checkpoints.maxFileBytes,
          maxStoreBytes: config.checkpoints.maxStoreBytes,
        }),
    },
    { provide: SESSION_FILE_EVENTS, useClass: EmitterSessionFileEvents },
    { provide: SESSION_FILE_JOURNAL, useClass: DiskSessionFileJournal },
    // The undo: the journal read by conversation, the disk written atomically and never through a
    // link, and the planner the preview and the undo share so they can never disagree.
    { provide: UNDO_JOURNAL, useClass: JournalUndoStore },
    { provide: UNDO_DISK, useClass: NodeUndoDisk },
    {
      provide: UndoPlanner,
      inject: [UNDO_JOURNAL, UNDO_DISK, CLOCK, PATH_LOCK],
      useFactory: (journal: UndoJournal, disk: UndoDisk, clock: Clock, lock: PathLock) =>
        new UndoPlanner(journal, disk, clock, lock),
    },
    {
      provide: ListUndoPointsUseCase,
      inject: [SessionRegistry, UndoPlanner],
      useFactory: (registry: SessionRegistry, planner: UndoPlanner) =>
        new ListUndoPointsUseCase(registry, planner),
    },
    {
      provide: RewindFilesUseCase,
      inject: [SessionRegistry, UndoPlanner, RecordAuditEventUseCase, CLOCK, SessionChangeMemory],
      useFactory: (
        registry: SessionRegistry,
        planner: UndoPlanner,
        trail: RecordAuditEventUseCase,
        clock: Clock,
        memory: SessionChangeMemory,
      ) => new RewindFilesUseCase(registry, planner, trail, clock, memory),
    },
    // The diffs of plan 08 (F3): what a session changed, read from the same journal and disk the undo
    // uses, and what its tools and rejections were — kept in memory, with the live session.
    { provide: SessionChangeMemory, useValue: new SessionChangeMemory() },
    {
      provide: CHANGE_STORES,
      inject: [UNDO_JOURNAL, UNDO_DISK, APP_CONFIG],
      useFactory: (journal: UndoJournal, disk: UndoDisk, config: AppConfig): ChangeStores => ({
        journal,
        disk,
        limits: { maxFileBytes: config.checkpoints.maxFileBytes },
      }),
    },
    {
      provide: CHANGE_WRITING,
      inject: [PATH_LOCK, RecordAuditEventUseCase, CLOCK],
      useFactory: (
        lock: PathLock,
        trail: RecordAuditEventUseCase,
        clock: Clock,
      ): ChangeWriting => ({
        lock,
        trail,
        clock,
      }),
    },
    {
      provide: ShowToolDiffUseCase,
      inject: [SessionRegistry, SessionChangeMemory, CHANGE_STORES, PENDING_PERMISSIONS],
      useFactory: (
        registry: SessionRegistry,
        memory: SessionChangeMemory,
        stores: ChangeStores,
        pending: PendingPermissions,
      ) => new ShowToolDiffUseCase(registry, memory, stores, pending),
    },
    {
      provide: ListSessionChangesUseCase,
      inject: [SessionRegistry, CHANGE_STORES],
      useFactory: (registry: SessionRegistry, stores: ChangeStores) =>
        new ListSessionChangesUseCase(registry, stores),
    },
    {
      provide: ReadSessionChangeUseCase,
      inject: [SessionRegistry, CHANGE_STORES],
      useFactory: (registry: SessionRegistry, stores: ChangeStores) =>
        new ReadSessionChangeUseCase(registry, stores),
    },
    {
      provide: RejectChangeUseCase,
      inject: [SessionRegistry, SessionChangeMemory, CHANGE_STORES, CHANGE_WRITING],
      useFactory: (
        registry: SessionRegistry,
        memory: SessionChangeMemory,
        stores: ChangeStores,
        writing: ChangeWriting,
      ) => new RejectChangeUseCase(registry, memory, stores, writing),
    },
    {
      provide: RestoreChangeUseCase,
      inject: [SessionRegistry, SessionChangeMemory, CHANGE_STORES, CHANGE_WRITING],
      useFactory: (
        registry: SessionRegistry,
        memory: SessionChangeMemory,
        stores: ChangeStores,
        writing: ChangeWriting,
      ) => new RestoreChangeUseCase(registry, memory, stores, writing),
    },
    SnapshotPurgeJob,
    // Where a conversation to continue ran, and who opened it here — `transcript` and provenance.
    { provide: RESUMABLE_CONVERSATION_SOURCE, useClass: TranscriptModuleConversationSource },
    // The two consumers of `permission.resolved` that need something from this module. They are
    // registered here and not in `PermissionModule` because that module deliberately knows nothing
    // about sessions, and one of these releases the agent loop of one.
    ReleaseAgentLoopOnResolved,
    RecordDecisionOnResolved,
    LogQuestionAnswered,
    WorkspaceModuleResolver,
    { provide: WORKSPACE_RESOLVER, useExisting: WorkspaceModuleResolver },
    { provide: FOLDER_LOCATOR, useExisting: WorkspaceModuleResolver },
    { provide: PENDING_PERMISSIONS, useClass: RegistryPendingPermissions },
    {
      provide: ListLiveSessionsUseCase,
      inject: [FOLDER_LOCATOR, SessionRegistry, PENDING_PERMISSIONS],
      useFactory: (
        folders: FolderLocator,
        registry: SessionRegistry,
        pending: PendingPermissions,
      ) => new ListLiveSessionsUseCase(folders, registry, pending),
    },
    RegistrySessionOwnership,
    {
      provide: SessionEnder,
      inject: [SessionRegistry, SESSION_BROADCASTER],
      useFactory: (registry: SessionRegistry, broadcaster: SessionBroadcaster) =>
        new SessionEnder(registry, broadcaster),
    },
    {
      provide: ReapIdleSessionsUseCase,
      inject: [SessionRegistry, SessionEnder, CLOCK, APP_CONFIG],
      useFactory: (
        registry: SessionRegistry,
        ender: SessionEnder,
        clock: Clock,
        config: AppConfig,
      ) => new ReapIdleSessionsUseCase(registry, ender, clock, config.session.idleTtlMs),
    },
    SessionReaperJob,
    {
      provide: ShutdownSessionsUseCase,
      inject: [SessionRegistry, SessionEnder],
      useFactory: (registry: SessionRegistry, ender: SessionEnder) =>
        new ShutdownSessionsUseCase(registry, ender),
    },
    {
      provide: StartSessionUseCase,
      inject: [
        WORKSPACE_RESOLVER,
        SessionRegistry,
        EngineRegistry,
        SESSION_BROADCASTER,
        CLOCK,
        ID_GENERATOR,
        APP_CONFIG,
        SESSION_ORIGIN_REPOSITORY,
        RESUMABLE_CONVERSATION_SOURCE,
        RecordAuditEventUseCase,
        ModelCatalog,
        SESSION_CONFIGURATION_SOURCE,
        SESSION_MCP_SERVERS_SOURCE,
        SESSION_EXTENSION_PATHS_SOURCE,
        NOTICE_STORE,
        USAGE_RECORDER,
        TURN_ADMISSION,
        SESSION_FACTS,
      ],
      useFactory: (
        workspaces: WorkspaceResolver,
        registry: SessionRegistry,
        engines: EngineRegistry,
        broadcaster: SessionBroadcaster,
        clock: Clock,
        ids: IdGenerator,
        config: AppConfig,
        origins: SessionOriginRepository,
        conversations: ResumableConversationSource,
        trail: RecordAuditEventUseCase,
        models: ModelCatalog,
        configuration: SessionConfigurationSource,
        mcpServers: SessionMcpServersSource,
        extensionPaths: SessionExtensionPathsSource,
        notices: NoticeStore,
        usage: UsageRecorder,
        admission: TurnAdmission,
        facts: SessionFacts,
      ) =>
        new StartSessionUseCase(
          workspaces,
          registry,
          engines,
          broadcaster,
          clock,
          ids,
          config.session.defaults,
          { origins },
          { conversations, trail },
          models,
          configuration,
          mcpServers,
          extensionPaths,
          notices,
          usage,
          admission,
          new SessionFactRecorder(facts, clock),
        ),
    },
    { provide: SESSION_FACTS, useClass: EmitterSessionFacts },
    PermissionFactsListener,

    // One per process, like the registry: the list is a property of the installation, and two
    // catalogues would ask the CLI twice for the same answer (S-36).
    { provide: CommandCatalog, useValue: new CommandCatalog() },
    { provide: ModelCatalog, useValue: new ModelCatalog() },
    {
      provide: PromptSessionUseCase,
      inject: [
        SessionRegistry,
        CommandCatalog,
        ID_GENERATOR,
        SESSION_BROADCASTER,
        PromptContextResolver,
        TURN_ADMISSION,
      ],
      useFactory: (
        registry: SessionRegistry,
        catalog: CommandCatalog,
        ids: IdGenerator,
        broadcaster: SessionBroadcaster,
        context: PromptContextResolver,
        admission: TurnAdmission,
      ) => new PromptSessionUseCase(registry, catalog, { ids, broadcaster, context, admission }),
    },
    // The composer (plan 08, F5): the references checked by the fence of `files`, the attachments
    // held in memory for their session and let go when it leaves the registry, and the catalogue a
    // draft asks before a session exists.
    {
      provide: REFERENCE_INSPECTOR,
      inject: [LOGGER],
      useFactory: (logger: Logger) => new FilesModuleReferenceInspector(new NodeFolderDisk(logger)),
    },
    {
      provide: ATTACHMENT_LIMITS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => config.composer.attachments,
    },
    {
      provide: AttachmentStore,
      inject: [CLOCK, APP_CONFIG, SessionRegistry],
      useFactory: (clock: Clock, config: AppConfig, registry: SessionRegistry) => {
        const store = new AttachmentStore(clock, config.composer.attachments);
        registry.onRemoved((id) => {
          store.discardSession(id.value);
        });
        return store;
      },
    },
    {
      provide: PromptContextResolver,
      inject: [REFERENCE_INSPECTOR, AttachmentStore],
      useFactory: (inspector: ReferenceInspector, attachments: AttachmentStore) =>
        new PromptContextResolver(inspector, attachments),
    },
    {
      provide: UploadAttachmentUseCase,
      inject: [SessionRegistry, AttachmentStore, ID_GENERATOR, APP_CONFIG],
      useFactory: (
        registry: SessionRegistry,
        store: AttachmentStore,
        ids: IdGenerator,
        config: AppConfig,
      ) => new UploadAttachmentUseCase(registry, store, ids, config.composer.attachments),
    },
    {
      provide: ReadCatalogUseCase,
      inject: [
        FOLDER_LOCATOR,
        SessionRegistry,
        CommandCatalog,
        ModelCatalog,
        EngineRegistry,
        ID_GENERATOR,
        APP_CONFIG,
      ],
      useFactory: (
        folders: FolderLocator,
        registry: SessionRegistry,
        commands: CommandCatalog,
        models: ModelCatalog,
        engines: EngineRegistry,
        sessionIds: IdGenerator,
        config: AppConfig,
      ) =>
        new ReadCatalogUseCase(
          folders,
          registry,
          { commands, models },
          { engines, sessionIds },
          {
            attachmentMaxBytes: config.composer.attachments.maxBytes,
            attachmentImageTypes: ATTACHMENT_IMAGE_TYPES,
            ...config.composer.context,
          },
        ),
    },
    {
      provide: CancelQueuedPromptUseCase,
      inject: [SessionRegistry],
      useFactory: (registry: SessionRegistry) => new CancelQueuedPromptUseCase(registry),
    },
    {
      provide: InspectSessionUseCase,
      inject: [SessionRegistry, ModelCatalog],
      useFactory: (registry: SessionRegistry, models: ModelCatalog) =>
        new InspectSessionUseCase(registry, models),
    },
    {
      provide: ListSessionCommandsUseCase,
      inject: [SessionRegistry, CommandCatalog, EngineRegistry],
      useFactory: (registry: SessionRegistry, catalog: CommandCatalog, engines: EngineRegistry) =>
        new ListSessionCommandsUseCase(registry, catalog, engines),
    },
    {
      provide: InterruptSessionUseCase,
      inject: [SessionRegistry],
      useFactory: (registry: SessionRegistry) => new InterruptSessionUseCase(registry),
    },
    {
      provide: SetSessionModelUseCase,
      inject: [SessionRegistry],
      useFactory: (registry: SessionRegistry) => new SetSessionModelUseCase(registry),
    },
    {
      provide: SetSessionPermissionModeUseCase,
      inject: [SessionRegistry, SESSION_PERMISSION_GATE],
      useFactory: (registry: SessionRegistry, gate: SessionPermissionGate) =>
        new SetSessionPermissionModeUseCase(registry, gate),
    },
    {
      provide: CloseSessionUseCase,
      inject: [SessionRegistry, SessionEnder],
      useFactory: (registry: SessionRegistry, ender: SessionEnder) =>
        new CloseSessionUseCase(registry, ender),
    },
    {
      provide: ToggleMcpServerUseCase,
      inject: [SessionRegistry],
      useFactory: (registry: SessionRegistry) => new ToggleMcpServerUseCase(registry),
    },
    {
      provide: ReconnectMcpServerUseCase,
      inject: [SessionRegistry],
      useFactory: (registry: SessionRegistry) => new ReconnectMcpServerUseCase(registry),
    },
    { provide: SESSION_HANDLERS.start, useClass: SessionStartHandler },
    { provide: SESSION_HANDLERS.rewind, useClass: SessionRewindHandler },
    {
      provide: SESSION_HANDLERS.rejectChange,
      inject: [RejectChangeUseCase],
      useFactory: (reject: RejectChangeUseCase) =>
        new ContractCommandHandler(
          'session.rejectChange',
          sessionSchemas.rejectChange,
          async (command, context) => ({
            sessionId: command.sessionId,
            type: 'session.rewound',
            payload: { ...(await reject.execute({ ...command, userId: context.userId })) },
          }),
        ),
    },
    {
      provide: SESSION_HANDLERS.restoreChange,
      inject: [RestoreChangeUseCase],
      useFactory: (restore: RestoreChangeUseCase) =>
        new ContractCommandHandler(
          'session.restoreChange',
          sessionSchemas.restoreChange,
          async (command, context) => ({
            sessionId: command.sessionId,
            type: 'session.rewound',
            payload: { ...(await restore.execute({ ...command, userId: context.userId })) },
          }),
        ),
    },
    {
      provide: SESSION_HANDLERS.prompt,
      inject: [PromptSessionUseCase],
      useFactory: (prompt: PromptSessionUseCase) =>
        new ContractCommandHandler(
          'session.prompt',
          sessionSchemas.prompt,
          async (command, context) =>
            // Queued and never refused for arriving mid-turn: it is what the engine does natively and
            // what the engine's own interface does. What is refused is a slash command the installation does
            // not have, and that refusal is this command's `error` (S-34). The prompt reaches the CLI
            // only after the ack, so no event of its turn can overtake it.
            ({
              afterAck: await prompt.execute(
                command.sessionId,
                command.text,
                context.userId,
                context.installId === null ? 'web' : 'mobile',
                command.attachments ?? [],
              ),
            }),
        ),
    },
    {
      provide: SESSION_HANDLERS.cancelQueuedPrompt,
      inject: [CancelQueuedPromptUseCase],
      useFactory: (cancel: CancelQueuedPromptUseCase) =>
        new ContractCommandHandler(
          'session.cancelQueuedPrompt',
          sessionSchemas.cancelQueued,
          (command, context) =>
            // Everybody watching sees the queue, so everybody is told it moved; a second cancel of
            // the same prompt changed nothing, and says nothing (S-159).
            cancel.execute(command.sessionId, command.queueId, context.userId)
              ? {
                  sessionId: command.sessionId,
                  type: 'prompt.dequeued',
                  payload: { queueId: command.queueId, reason: 'cancelled' },
                }
              : undefined,
        ),
    },
    {
      provide: CompactSessionUseCase,
      inject: [SessionRegistry, PromptSessionUseCase],
      useFactory: (registry: SessionRegistry, prompts: PromptSessionUseCase) =>
        new CompactSessionUseCase(registry, prompts),
    },
    {
      provide: SESSION_HANDLERS.compact,
      inject: [CompactSessionUseCase],
      useFactory: (compact: CompactSessionUseCase) =>
        new ContractCommandHandler(
          'session.compact',
          sessionSchemas.session,
          async (command, context) =>
            // Through the queue, like the prompt it becomes: acknowledged before its turn starts.
            ({
              afterAck: await compact.execute(
                command.sessionId,
                context.userId,
                context.installId === null ? 'web' : 'mobile',
              ),
            }),
        ),
    },
    {
      provide: SESSION_HANDLERS.interrupt,
      inject: [InterruptSessionUseCase],
      useFactory: (interrupt: InterruptSessionUseCase) =>
        new ContractCommandHandler(
          'session.interrupt',
          sessionSchemas.session,
          (command, context) => interrupt.execute(command.sessionId, context.userId),
        ),
    },
    {
      provide: SESSION_HANDLERS.setModel,
      inject: [SetSessionModelUseCase],
      useFactory: (setModel: SetSessionModelUseCase) =>
        new ContractCommandHandler('session.setModel', sessionSchemas.model, (command, context) =>
          setModel.execute(command.sessionId, command.model, context.userId),
        ),
    },
    {
      provide: SESSION_HANDLERS.setPermissionMode,
      inject: [SetSessionPermissionModeUseCase],
      useFactory: (setMode: SetSessionPermissionModeUseCase) =>
        new ContractCommandHandler(
          'session.setPermissionMode',
          sessionSchemas.mode,
          (command, context) => setMode.execute(command.sessionId, command.mode, context.userId),
        ),
    },
    {
      provide: SESSION_HANDLERS.close,
      inject: [CloseSessionUseCase],
      useFactory: (close: CloseSessionUseCase) =>
        new ContractCommandHandler('session.close', sessionSchemas.session, (command, context) =>
          close.execute(command.sessionId, context.userId),
        ),
    },
    {
      provide: SESSION_HANDLERS.toggleMcpServer,
      inject: [ToggleMcpServerUseCase],
      useFactory: (toggle: ToggleMcpServerUseCase) =>
        new ContractCommandHandler(
          'session.toggleMcpServer',
          sessionSchemas.toggleMcpServer,
          async (command, context) => {
            const servers = await toggle.execute(
              command.sessionId,
              command.name,
              command.enabled,
              context.userId,
            );
            // Already in the state asked for: the ack above is the whole answer — S-92.
            return servers === null
              ? undefined
              : {
                  sessionId: command.sessionId,
                  type: 'session.mcpStatusChanged',
                  payload: { servers },
                };
          },
        ),
    },
    {
      provide: SESSION_HANDLERS.reconnectMcpServer,
      inject: [ReconnectMcpServerUseCase],
      useFactory: (reconnect: ReconnectMcpServerUseCase) =>
        new ContractCommandHandler(
          'session.reconnectMcpServer',
          sessionSchemas.reconnectMcpServer,
          async (command, context) => ({
            sessionId: command.sessionId,
            type: 'session.mcpStatusChanged',
            payload: {
              servers: await reconnect.execute(command.sessionId, command.name, context.userId),
            },
          }),
        ),
    },
    {
      // No use case behind it: the language of a **connection** is transport state, and routing it
      // through `application/` would add a layer that only forwards.
      provide: SESSION_HANDLERS.setLocale,
      useValue: new ContractCommandHandler(
        'session.setLocale',
        sessionSchemas.locale,
        (command, context) => {
          context.setLocale(command.locale);
        },
      ),
    },
    {
      // Also without a use case, and also idempotent: a connection asking to stop receiving
      // something it is already not receiving has got what it wanted.
      provide: SESSION_HANDLERS.detach,
      useValue: new ContractCommandHandler(
        'session.detach',
        sessionSchemas.session,
        (command, context) => {
          context.detach(command.sessionId);
        },
      ),
    },
  ],
  exports: [
    ...Object.values(SESSION_HANDLERS),
    // What a run of a workflow opens and drives its sessions by (plan 32, B-26).
    StartSessionUseCase,
    PromptSessionUseCase,
    InterruptSessionUseCase,
    CloseSessionUseCase,
    // The mode a plan a workflow approved goes on in (plan 35, D-14).
    SetSessionPermissionModeUseCase,
    RegistrySessionOwnership,
    SessionRegistryModule,
    EngineRegistry,
    ShutdownSessionsUseCase,
    SessionReaperJob,
  ],
})
export class SessionModule {}
