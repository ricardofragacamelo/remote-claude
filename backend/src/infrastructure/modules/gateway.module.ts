import { Module } from '@nestjs/common';
import type { Provider } from '@nestjs/common';

import { WS_COMMAND_HANDLERS } from '@adapter/inbound/ws/ws-command';
import type { WsCommandHandler } from '@adapter/inbound/ws/ws-command';
import { FolderWatches } from '@application/files';
import { AttachSessionUseCase, SessionRegistry } from '@application/session';
import { SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { DIAG_HANDLERS } from '@adapter/inbound/ws/diag/diag-commands';
import { PERMISSION_HANDLERS } from '@adapter/inbound/ws/permission/permission-commands';
import { DiagSessionOwnership } from '@adapter/outbound/diag/diag-session.ownership';
import { RegistrySessionOwnership } from '@adapter/outbound/session/registry-session.ownership';
import { SessionAttachHandler } from '@adapter/inbound/ws/session/session-attach.gateway-handler';
import { SESSION_HANDLERS } from '@adapter/inbound/ws/session/session-commands';
import { ConnectionWatchRelease } from '@adapter/inbound/ws/files/connection-watch.release';
import { SocketWatchSinks } from '@adapter/inbound/ws/files/socket-watch.sinks';
import {
  WorkspaceWatchHandler,
  workspaceUnwatchHandler,
} from '@adapter/inbound/ws/files/workspace-watch.gateway-handler';
import { FollowTranscriptUseCase, TranscriptStoreRegistry } from '@application/transcript';
import {
  AttachTerminalUseCase,
  CloseTerminalUseCase,
  DetachTerminalUseCase,
  ResizeTerminalUseCase,
  TerminalRegistry,
  WriteTerminalInputUseCase,
} from '@application/terminal';
import { TerminalAttachHandler } from '@adapter/inbound/ws/terminal/terminal-attach.gateway-handler';
import { terminalCloseHandler } from '@adapter/inbound/ws/terminal/terminal-close.gateway-handler';
import { terminalDetachHandler } from '@adapter/inbound/ws/terminal/terminal-detach.gateway-handler';
import { terminalInputHandler } from '@adapter/inbound/ws/terminal/terminal-input.gateway-handler';
import { TerminalOpenHandler } from '@adapter/inbound/ws/terminal/terminal-open.gateway-handler';
import { terminalResizeHandler } from '@adapter/inbound/ws/terminal/terminal-resize.gateway-handler';
import { ConnectionFollowRelease } from '@adapter/inbound/ws/transcript/connection-follow.release';
import { SocketFollowSinks } from '@adapter/inbound/ws/transcript/socket-follow.sinks';
import {
  TranscriptFollowHandler,
  transcriptUnfollowHandler,
} from '@adapter/inbound/ws/transcript/transcript-follow.gateway-handler';
import { FollowLogsUseCase } from '@application/diagnostics';
import {
  DiagLogsFollowHandler,
  diagLogsUnfollowHandler,
} from '@adapter/inbound/ws/diagnostics/diag-logs-follow.gateway-handler';
import {
  LOG_FOLLOW_MAX_BUFFERED_BYTES,
  SocketLogFollowSinks,
} from '@adapter/inbound/ws/diagnostics/socket-log-follow.sinks';
import { SubscriptionRelease } from '@adapter/inbound/ws/subscription.release';
import {
  AuditFollowHandler,
  auditUnfollowHandler,
} from '@adapter/inbound/ws/audit/audit-follow.gateway-handler';
import { FollowAuditUseCase } from '@application/audit';
import { WORKFLOW_RUN_REPOSITORY, WorkflowBuilder } from '@application/workflow';
import type { WorkflowRunRepository } from '@application/workflow';
import {
  WorkflowWatchHandler,
  WorkflowWatchHub,
  workflowUnwatchHandler,
} from '@adapter/inbound/ws/workflow/workflow-watch.gateway-handler';
import {
  BuilderWatchHub,
  WorkflowBuilderWatchHandler,
  builderUnwatchHandler,
} from '@adapter/inbound/ws/workflow/workflow-builder-watch.gateway-handler';
import { FollowDecisionsUseCase } from '@application/decision';
import {
  DecisionFollowHandler,
  decisionUnfollowHandler,
} from '@adapter/inbound/ws/decision/decision-follow.gateway-handler';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { AppGateway } from '../websocket/app.gateway';
import { ConnectionRegistry } from '../websocket/connection-registry';
import { FrameBuilder } from '../websocket/frame-builder';
import { SessionHub } from '../websocket/session-hub';
import { TerminalHub } from '../websocket/terminal-hub';
import { AuditQueryModule } from './audit-query.module';
import { WorkflowModule } from './workflow.module';
import { DecisionModule } from './decision.module';
import { AuthModule } from './auth.module';
import { DiagModule } from './diag.module';
import { DiagnosticsModule } from './diagnostics.module';
import { FilesModule } from './files.module';
import { PermissionModule } from './permission.module';
import { SessionModule } from './session.module';
import { TerminalModule } from './terminal.module';
import { TranscriptModule } from './transcript.module';
import { WebsocketModule } from './websocket.module';

/** DI token of `workspace.unwatch`, a plain contract command. */
const FILES_UNWATCH_HANDLER = Symbol('workspace.unwatch handler');

/** DI token of `transcript.unfollow`, a plain contract command. */
const TRANSCRIPT_UNFOLLOW_HANDLER = Symbol('transcript.unfollow handler');

/** DI token of `diag.logs.unfollow`, a plain contract command. */
const DIAG_LOGS_UNFOLLOW_HANDLER = Symbol('diag.logs.unfollow handler');

/** DI token of what lets go of the follows of the log of a socket that went. */
const DIAG_LOGS_RELEASE = Symbol('diag.logs release');

/** DI token of `audit.unfollow`, a plain contract command. */
const AUDIT_UNFOLLOW_HANDLER = Symbol('audit.unfollow handler');

/** DI token of what lets go of the follows of the trail of a socket that went. */
const AUDIT_RELEASE = Symbol('audit release');

/** DI token of `decision.unfollow`, a plain contract command. */
const DECISION_UNFOLLOW_HANDLER = Symbol('decision.unfollow handler');

/** DI token of what lets go of the follows of the decision box of a socket that went. */
const DECISION_RELEASE = Symbol('decision release');

/** DI token of `workflow.unwatch`, a plain contract command. */
const WORKFLOW_UNWATCH_HANDLER = Symbol('workflow.unwatch handler');

/** DI token of what lets go of the watches of runs of a socket that went. */
const WORKFLOW_RELEASE = Symbol('workflow release');

/** DI token of `workflowBuilder.unwatch`, a plain contract command (plan 39, B-07). */
const BUILDER_UNWATCH_HANDLER = Symbol('workflowBuilder.unwatch handler');

/** DI token of what lets go of the watches of the assistant of a socket that went. */
const BUILDER_RELEASE = Symbol('workflowBuilder release');

/** DI tokens of the four `terminal.*` commands plain enough for `ContractCommandHandler`. */
const TERMINAL_INPUT_HANDLER = Symbol('terminal.input handler');
const TERMINAL_RESIZE_HANDLER = Symbol('terminal.resize handler');
const TERMINAL_CLOSE_HANDLER = Symbol('terminal.close handler');
const TERMINAL_DETACH_HANDLER = Symbol('terminal.detach handler');

/** What lets go of the follows a socket that went held — of the log, or of the trail. */
function followRelease(
  provide: symbol,
  follower: typeof FollowLogsUseCase | typeof FollowAuditUseCase | typeof FollowDecisionsUseCase,
  op: string,
  what: string,
): Provider {
  return {
    provide,
    inject: [ConnectionRegistry, follower, LOGGER],
    useFactory: (
      registry: ConnectionRegistry,
      follows: Pick<FollowAuditUseCase, 'release'>,
      logger: Logger,
    ) =>
      new SubscriptionRelease(
        registry,
        (connectionId) => follows.release(connectionId),
        (connectionId, released) => {
          logger.debug(
            { op, layer: 'adapter', connectionId, released },
            `${what} follows of a closed connection released`,
          );
        },
      ),
  };
}

/**
 * The gateway, and the table of commands it routes over.
 *
 * A command of the contract becomes a line in this list and a file in
 * `adapter/inbound/ws/<domain>/`. The gateway itself never grows a branch per command.
 */
const HANDLERS = [
  ...Object.values(DIAG_HANDLERS),
  SessionAttachHandler,
  ...Object.values(SESSION_HANDLERS),
  ...Object.values(PERMISSION_HANDLERS),
  WorkspaceWatchHandler,
  FILES_UNWATCH_HANDLER,
  TranscriptFollowHandler,
  TRANSCRIPT_UNFOLLOW_HANDLER,
  DiagLogsFollowHandler,
  DIAG_LOGS_UNFOLLOW_HANDLER,
  AuditFollowHandler,
  AUDIT_UNFOLLOW_HANDLER,
  DecisionFollowHandler,
  DECISION_UNFOLLOW_HANDLER,
  WorkflowWatchHandler,
  WORKFLOW_UNWATCH_HANDLER,
  WorkflowBuilderWatchHandler,
  BUILDER_UNWATCH_HANDLER,
  TerminalOpenHandler,
  TerminalAttachHandler,
  TERMINAL_INPUT_HANDLER,
  TERMINAL_RESIZE_HANDLER,
  TERMINAL_CLOSE_HANDLER,
  TERMINAL_DETACH_HANDLER,
];

@Module({
  imports: [
    AuditQueryModule,
    AuthModule,
    DecisionModule,
    DiagModule,
    DiagnosticsModule,
    FilesModule,
    PermissionModule,
    SessionModule,
    TerminalModule,
    TranscriptModule,
    WebsocketModule,
    WorkflowModule,
  ],
  providers: [
    TerminalOpenHandler,
    {
      provide: TerminalAttachHandler,
      inject: [AttachTerminalUseCase, TerminalHub],
      useFactory: (attachTerminal: AttachTerminalUseCase, hub: TerminalHub) =>
        new TerminalAttachHandler(attachTerminal, hub),
    },
    {
      provide: TERMINAL_INPUT_HANDLER,
      inject: [WriteTerminalInputUseCase, TerminalRegistry, TerminalHub],
      useFactory: (
        writeInput: WriteTerminalInputUseCase,
        registry: TerminalRegistry,
        hub: TerminalHub,
      ) => terminalInputHandler(writeInput, registry, hub),
    },
    {
      provide: TERMINAL_RESIZE_HANDLER,
      inject: [ResizeTerminalUseCase],
      useFactory: (resize: ResizeTerminalUseCase) => terminalResizeHandler(resize),
    },
    {
      provide: TERMINAL_CLOSE_HANDLER,
      inject: [CloseTerminalUseCase],
      useFactory: (close: CloseTerminalUseCase) => terminalCloseHandler(close),
    },
    {
      provide: TERMINAL_DETACH_HANDLER,
      inject: [DetachTerminalUseCase],
      useFactory: (detach: DetachTerminalUseCase) => terminalDetachHandler(detach),
    },
    {
      // Composed here, where both kinds of session are already in scope: `session.attach` asks
      // whether this user owns this stream, and a live session and the diagnostic round trip are
      // two different things that can both answer yes.
      provide: AttachSessionUseCase,
      inject: [RegistrySessionOwnership, DiagSessionOwnership, SessionRegistry],
      useFactory: (
        live: RegistrySessionOwnership,
        diag: DiagSessionOwnership,
        registry: SessionRegistry,
      ) => new AttachSessionUseCase([live, diag], registry),
    },
    SessionAttachHandler,
    {
      // The stream of a watched folder: one sink per `watchId`, numbering its own `seq` and
      // owing an overflow to a socket that fell behind (plan 07, B-23).
      provide: SocketWatchSinks,
      inject: [ConnectionRegistry, FrameBuilder, SessionHub, SCHEDULER, LOGGER, APP_CONFIG],
      useFactory: (
        registry: ConnectionRegistry,
        frames: FrameBuilder,
        hub: SessionHub,
        scheduler: Scheduler,
        logger: Logger,
        config: AppConfig,
      ) =>
        new SocketWatchSinks({
          registry,
          frames,
          hub,
          scheduler,
          logger,
          maxBufferedBytes: config.files.watch.maxBufferedBytes,
        }),
    },
    {
      provide: WorkspaceWatchHandler,
      inject: [FolderWatches, SocketWatchSinks, LOGGER],
      useFactory: (watches: FolderWatches, sinks: SocketWatchSinks, logger: Logger) =>
        new WorkspaceWatchHandler(watches, sinks, logger),
    },
    {
      provide: FILES_UNWATCH_HANDLER,
      inject: [FolderWatches, LOGGER],
      useFactory: (watches: FolderWatches, logger: Logger) =>
        workspaceUnwatchHandler(watches, logger),
    },
    {
      // A socket that goes takes its watched folders with it, whatever closed it (S-142, S-147).
      provide: ConnectionWatchRelease,
      inject: [ConnectionRegistry, FolderWatches, LOGGER],
      useFactory: (registry: ConnectionRegistry, watches: FolderWatches, logger: Logger) =>
        new ConnectionWatchRelease(registry, watches, logger),
    },
    {
      // The stream of a followed conversation: one sink per `followId`, numbering its own `seq`
      // (plan 22, B-17).
      provide: SocketFollowSinks,
      inject: [ConnectionRegistry, FrameBuilder, SessionHub, LOGGER],
      useFactory: (
        registry: ConnectionRegistry,
        frames: FrameBuilder,
        hub: SessionHub,
        logger: Logger,
      ) => new SocketFollowSinks({ registry, frames, hub, logger }),
    },
    {
      provide: TranscriptFollowHandler,
      inject: [FollowTranscriptUseCase, SocketFollowSinks, LOGGER, TranscriptStoreRegistry],
      useFactory: (
        follower: FollowTranscriptUseCase,
        sinks: SocketFollowSinks,
        logger: Logger,
        engines: TranscriptStoreRegistry,
      ) => new TranscriptFollowHandler(follower, sinks, logger, engines),
    },
    {
      provide: TRANSCRIPT_UNFOLLOW_HANDLER,
      inject: [FollowTranscriptUseCase, LOGGER],
      useFactory: (follower: FollowTranscriptUseCase, logger: Logger) =>
        transcriptUnfollowHandler(follower, logger),
    },
    {
      // A socket that goes takes the conversations it followed with it, whatever closed it (S-67).
      provide: ConnectionFollowRelease,
      inject: [ConnectionRegistry, FollowTranscriptUseCase, LOGGER],
      useFactory: (
        registry: ConnectionRegistry,
        follower: FollowTranscriptUseCase,
        logger: Logger,
      ) => new ConnectionFollowRelease(registry, follower, logger),
    },
    {
      // The stream of a follow of the backend's log: one sink per `followId`, numbering its own
      // `seq`, and owing a `gap` to a socket that fell behind (plan 18, B-36, R-08).
      provide: SocketLogFollowSinks,
      inject: [ConnectionRegistry, FrameBuilder, SessionHub, LOGGER],
      useFactory: (
        registry: ConnectionRegistry,
        frames: FrameBuilder,
        hub: SessionHub,
        logger: Logger,
      ) =>
        new SocketLogFollowSinks({
          registry,
          frames,
          hub,
          logger,
          maxBufferedBytes: LOG_FOLLOW_MAX_BUFFERED_BYTES,
        }),
    },
    {
      provide: DiagLogsFollowHandler,
      inject: [FollowLogsUseCase, SocketLogFollowSinks, LOGGER],
      useFactory: (follower: FollowLogsUseCase, sinks: SocketLogFollowSinks, logger: Logger) =>
        new DiagLogsFollowHandler(follower, sinks, logger),
    },
    {
      provide: DIAG_LOGS_UNFOLLOW_HANDLER,
      inject: [FollowLogsUseCase, LOGGER],
      useFactory: (follower: FollowLogsUseCase, logger: Logger) =>
        diagLogsUnfollowHandler(follower, logger),
    },
    // A socket that goes takes its follows of the log with it, and the server's ceiling gets the
    // places back (S-128).
    followRelease(DIAG_LOGS_RELEASE, FollowLogsUseCase, 'diag.logs.follow', 'log'),
    {
      // The live trail (plan 14, B-24): one numbered stream per follow, notices only.
      provide: AuditFollowHandler,
      inject: [FollowAuditUseCase, ConnectionRegistry, FrameBuilder, SessionHub, LOGGER],
      useFactory: (
        follower: FollowAuditUseCase,
        registry: ConnectionRegistry,
        frames: FrameBuilder,
        hub: SessionHub,
        logger: Logger,
      ) => new AuditFollowHandler(follower, { registry, frames, hub, logger }),
    },
    {
      provide: AUDIT_UNFOLLOW_HANDLER,
      inject: [FollowAuditUseCase, LOGGER],
      useFactory: (follower: FollowAuditUseCase, logger: Logger) =>
        auditUnfollowHandler(follower, logger),
    },
    // A socket that goes takes its follows of the trail with it (S-162).
    followRelease(AUDIT_RELEASE, FollowAuditUseCase, 'audit.follow', 'trail'),
    {
      // The live decision box (plan 31, B-09): one numbered stream per follow.
      provide: DecisionFollowHandler,
      inject: [FollowDecisionsUseCase, ConnectionRegistry, FrameBuilder, SessionHub, LOGGER],
      useFactory: (
        follower: FollowDecisionsUseCase,
        registry: ConnectionRegistry,
        frames: FrameBuilder,
        hub: SessionHub,
        logger: Logger,
      ) => new DecisionFollowHandler(follower, { registry, frames, hub, logger }),
    },
    {
      provide: DECISION_UNFOLLOW_HANDLER,
      inject: [FollowDecisionsUseCase, LOGGER],
      useFactory: (follower: FollowDecisionsUseCase, logger: Logger) =>
        decisionUnfollowHandler(follower, logger),
    },
    // A socket that goes takes its follows of the box with it (S-55).
    followRelease(DECISION_RELEASE, FollowDecisionsUseCase, 'decision.follow', 'decision box'),
    // The live runs (plan 32, B-30): one numbered stream per connection, every watch on it.
    WorkflowWatchHub,
    {
      provide: WorkflowWatchHandler,
      inject: [WorkflowWatchHub, WORKFLOW_RUN_REPOSITORY, LOGGER],
      useFactory: (hub: WorkflowWatchHub, runs: WorkflowRunRepository, logger: Logger) =>
        new WorkflowWatchHandler({ hub, runs, logger }),
    },
    {
      provide: WORKFLOW_UNWATCH_HANDLER,
      inject: [WorkflowWatchHub, LOGGER],
      useFactory: (hub: WorkflowWatchHub, logger: Logger) => workflowUnwatchHandler(hub, logger),
    },
    {
      // A socket that goes takes its watches of runs with it.
      provide: WORKFLOW_RELEASE,
      inject: [ConnectionRegistry, WorkflowWatchHub, LOGGER],
      useFactory: (registry: ConnectionRegistry, hub: WorkflowWatchHub, logger: Logger) =>
        new SubscriptionRelease(
          registry,
          (connectionId) => hub.release(connectionId),
          (connectionId, released) => {
            logger.debug(
              { op: 'workflow.watch', layer: 'adapter', connectionId, released },
              'run watches of a closed connection released',
            );
          },
        ),
    },
    // The live conversations of the workflow assistant (plan 39, B-07).
    BuilderWatchHub,
    {
      provide: WorkflowBuilderWatchHandler,
      inject: [BuilderWatchHub, WorkflowBuilder, LOGGER],
      useFactory: (hub: BuilderWatchHub, builder: WorkflowBuilder, logger: Logger) =>
        new WorkflowBuilderWatchHandler({ hub, builder, logger }),
    },
    {
      provide: BUILDER_UNWATCH_HANDLER,
      inject: [BuilderWatchHub, LOGGER],
      useFactory: (hub: BuilderWatchHub, logger: Logger) => builderUnwatchHandler(hub, logger),
    },
    {
      // A socket that goes takes its watches of the assistant with it (S-35).
      provide: BUILDER_RELEASE,
      inject: [ConnectionRegistry, BuilderWatchHub, LOGGER],
      useFactory: (registry: ConnectionRegistry, hub: BuilderWatchHub, logger: Logger) =>
        new SubscriptionRelease(
          registry,
          (connectionId) => hub.release(connectionId),
          (connectionId, released) => {
            logger.debug(
              { op: 'workflowBuilder.watch', layer: 'adapter', connectionId, released },
              'assistant watches of a closed connection released',
            );
          },
        ),
    },
    {
      provide: WS_COMMAND_HANDLERS,
      inject: [...HANDLERS],
      useFactory: (...handlers: WsCommandHandler[]) => handlers,
    },
    AppGateway,
  ],
  // The lifecycle closes the sockets at its own step of the shutdown, so it needs the gateway.
  exports: [AppGateway],
})
export class GatewayModule {}
