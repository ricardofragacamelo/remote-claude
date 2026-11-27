import { Module } from '@nestjs/common';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  AttachTerminalUseCase,
  CloseTerminalUseCase,
  DetachTerminalUseCase,
  EndTerminalsForUserUseCase,
  ListTerminalsUseCase,
  OpenTerminalUseCase,
  PTY_PORT,
  ReadTerminalProfilesUseCase,
  ReapTerminalsUseCase,
  ResizeTerminalUseCase,
  ResolveTerminalProfileUseCase,
  SaveTerminalProfilesUseCase,
  SHELL_CATALOG,
  ShutdownTerminalsUseCase,
  TERMINAL_ALLOWLIST_SOURCE,
  TERMINAL_BROADCASTER,
  TERMINAL_MIRROR_PORT,
  TERMINAL_SETTINGS_REPOSITORY,
  TERMINAL_TRAIL_REPORTER,
  TerminalEnder,
  TerminalRegistry,
  TerminalTrail,
  WriteTerminalInputUseCase,
} from '@application/terminal';
import type {
  PtyHandle,
  PtyPort,
  ShellCatalog,
  TerminalAllowlistSource,
  TerminalBroadcaster,
  TerminalMirrorPort,
  TerminalSettingsRepository,
  TerminalTrailReporter,
} from '@application/terminal';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { TerminalSpawnFailedError } from '@domain/terminal';
import { TerminalController } from '@adapter/inbound/http/terminal/terminal.controller';
import { TerminalAllowlistReloadListener } from '@adapter/outbound/terminal/terminal-allowlist-reload.listener';
import { HubTerminalBroadcaster } from '@adapter/outbound/terminal/hub-terminal.broadcaster';
import { NodePtyAdapter } from '@adapter/outbound/terminal/node-pty.adapter';
import { XtermHeadlessMirrorPort } from '@adapter/outbound/terminal/xterm-headless.mirror';
import { NodeShellCatalog } from '@adapter/outbound/terminal/node-shell-catalog';
import { loggingTerminalTrailReporter } from '@adapter/outbound/terminal/logging-terminal-trail.reporter';
import { DrizzleTerminalSettingsRepository } from '@adapter/outbound/persistence/terminal/drizzle-terminal-settings.repository';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { TerminalReaperJob } from '../jobs/terminal-reaper.job';
import { TerminalHub } from '../websocket/terminal-hub';
import { TerminalWatcherTracker } from '../websocket/terminal-watcher-tracker';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { WebsocketModule } from './websocket.module';
import { WorkspaceModule } from './workspace.module';

/** How long output is coalesced, and the ceiling per frame (B-08, D-05) — not yet configuration. */
const FLOW = { coalesceWindowMs: 10, maxFrameBytes: 65_536 };

/**
 * The two marks of D-05's hysteresis — same 1 MiB high mark as the file watcher's own
 * `RC_FILES_WATCH_MAX_BUFFERED_BYTES`, a quarter of that to resume, and a recheck quick enough
 * that a terminal paused by a flood (`yes`) notices the moment it drains. Not yet configuration,
 * same as `FLOW` above — both are the coalescer/flow mechanism's own numbers, not an operator knob.
 */
const BACKPRESSURE = { highWaterBytes: 1_048_576, lowWaterBytes: 262_144, recheckIntervalMs: 100 };

/** A `PtyPort` whose every `start` fails the same way — what stands in when the real one did not load. */
class FailingPtyPort implements PtyPort {
  constructor(private readonly cause: unknown) {}

  start(): PtyHandle {
    throw new TerminalSpawnFailedError(this.cause);
  }
}

/**
 * Decides whether `node-pty` is worth loading at all, and refuses to boot when it is owed and
 * cannot be had (D-04, S-62, S-63).
 *
 * - Off for everyone (the `terminal:` section absent or empty): the native module is never
 *   required — `allowsTerminal` already refuses every `terminal.open` before a spawn is ever
 *   attempted, so this stand-in's `start` only matters for the edge a live reload can open:
 *   somebody added to `terminal:` after boot, on a backend that never loaded `node-pty` because
 *   nobody was named at the time. That restart is still owed — the native module's one chance to
 *   load was boot itself.
 * - Open to at least one person: `node-pty` **must** load, or this boot would offer what it
 *   cannot deliver — a missing or unbuildable native module stops it outright, the same as any
 *   other configuration this product cannot honour.
 */
export async function ptyPortFactory(
  logger: Logger,
  allowlist: TerminalAllowlistSource,
  load: () => Promise<PtyPort> = () => NodePtyAdapter.create(FLOW, logger),
): Promise<PtyPort> {
  if (!allowlist.anyTerminalUsers()) {
    logger.info(
      { op: 'terminal.pty.load', layer: 'infrastructure' },
      'terminal is off for everyone at boot — node-pty is not loaded (D-04)',
    );
    return new FailingPtyPort(
      new Error(
        'the terminal was off for everyone when this backend booted; restart it to pick up a reload that opens it',
      ),
    );
  }

  // No `catch`: a rejection here is the boot's own — the terminal is owed to somebody and cannot be
  // given (S-62).
  return await load();
}

/**
 * The `terminal` module: the use cases of F1, and `GET /terminals` (plan 12).
 *
 * `terminal.*` itself is `GatewayModule`'s to route — this module exports the use cases and the
 * ports the handlers of `adapter/inbound/ws/terminal/` call, same shape as `session`.
 */
@Module({
  imports: [AuditModule, AuthModule, WebsocketModule, WorkspaceModule],
  controllers: [TerminalController],
  providers: [
    {
      provide: TerminalRegistry,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new TerminalRegistry(config.terminal.limits),
    },
    {
      provide: PTY_PORT,
      inject: [LOGGER, TERMINAL_ALLOWLIST_SOURCE],
      useFactory: (logger: Logger, allowlist: TerminalAllowlistSource) =>
        ptyPortFactory(logger, allowlist),
    },
    {
      provide: TERMINAL_MIRROR_PORT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        new XtermHeadlessMirrorPort(config.terminal.scrollbackLines),
    },
    { provide: TERMINAL_BROADCASTER, useClass: HubTerminalBroadcaster },
    {
      provide: SHELL_CATALOG,
      inject: [LOGGER],
      useFactory: (logger: Logger) => new NodeShellCatalog(logger),
    },
    { provide: TERMINAL_SETTINGS_REPOSITORY, useClass: DrizzleTerminalSettingsRepository },
    {
      provide: TERMINAL_TRAIL_REPORTER,
      inject: [LOGGER],
      useFactory: loggingTerminalTrailReporter,
    },
    {
      provide: TerminalTrail,
      inject: [RecordAuditEventUseCase, TERMINAL_TRAIL_REPORTER, CLOCK],
      useFactory: (
        record: RecordAuditEventUseCase,
        reporter: TerminalTrailReporter,
        clock: Clock,
      ) => new TerminalTrail(record, reporter, clock),
    },
    {
      provide: ReadTerminalProfilesUseCase,
      inject: [SHELL_CATALOG, TERMINAL_SETTINGS_REPOSITORY],
      useFactory: (catalog: ShellCatalog, settings: TerminalSettingsRepository) =>
        new ReadTerminalProfilesUseCase(catalog, settings),
    },
    {
      provide: SaveTerminalProfilesUseCase,
      inject: [SHELL_CATALOG, TERMINAL_SETTINGS_REPOSITORY, CLOCK],
      useFactory: (catalog: ShellCatalog, settings: TerminalSettingsRepository, clock: Clock) =>
        new SaveTerminalProfilesUseCase(catalog, settings, clock),
    },
    {
      provide: ResolveTerminalProfileUseCase,
      inject: [SHELL_CATALOG, TERMINAL_SETTINGS_REPOSITORY],
      useFactory: (catalog: ShellCatalog, settings: TerminalSettingsRepository) =>
        new ResolveTerminalProfileUseCase(catalog, settings),
    },
    {
      provide: TerminalEnder,
      inject: [TERMINAL_BROADCASTER],
      useFactory: (broadcaster: TerminalBroadcaster) => new TerminalEnder(broadcaster),
    },
    {
      provide: OpenTerminalUseCase,
      inject: [
        TERMINAL_ALLOWLIST_SOURCE,
        ResolveWorkspaceUseCase,
        TerminalRegistry,
        PTY_PORT,
        TERMINAL_MIRROR_PORT,
        TERMINAL_BROADCASTER,
        TerminalEnder,
        ID_GENERATOR,
        CLOCK,
        APP_CONFIG,
        SCHEDULER,
        ResolveTerminalProfileUseCase,
        TerminalTrail,
      ],
      useFactory: (
        allowlist: TerminalAllowlistSource,
        workspaces: ResolveWorkspaceUseCase,
        registry: TerminalRegistry,
        pty: PtyPort,
        mirrors: TerminalMirrorPort,
        broadcaster: TerminalBroadcaster,
        ender: TerminalEnder,
        ids: IdGenerator,
        clock: Clock,
        config: AppConfig,
        scheduler: Scheduler,
        profiles: ResolveTerminalProfileUseCase,
        trail: TerminalTrail,
      ) =>
        new OpenTerminalUseCase(
          allowlist,
          workspaces,
          registry,
          pty,
          mirrors,
          broadcaster,
          ender,
          ids,
          clock,
          config.oidc.webClientId,
          config.terminal.stepUpWindowMs,
          scheduler,
          BACKPRESSURE,
          { profiles, trail },
        ),
    },
    {
      provide: AttachTerminalUseCase,
      inject: [
        TERMINAL_ALLOWLIST_SOURCE,
        TerminalRegistry,
        TERMINAL_BROADCASTER,
        CLOCK,
        APP_CONFIG,
        TerminalTrail,
      ],
      useFactory: (
        allowlist: TerminalAllowlistSource,
        registry: TerminalRegistry,
        broadcaster: TerminalBroadcaster,
        clock: Clock,
        config: AppConfig,
        trail: TerminalTrail,
      ) =>
        new AttachTerminalUseCase(
          allowlist,
          registry,
          broadcaster,
          clock,
          config.oidc.webClientId,
          config.terminal.stepUpWindowMs,
          trail,
        ),
    },
    {
      provide: WriteTerminalInputUseCase,
      inject: [TerminalRegistry, CLOCK],
      useFactory: (registry: TerminalRegistry, clock: Clock) =>
        new WriteTerminalInputUseCase(registry, clock),
    },
    {
      provide: ResizeTerminalUseCase,
      inject: [TerminalRegistry],
      useFactory: (registry: TerminalRegistry) => new ResizeTerminalUseCase(registry),
    },
    {
      provide: CloseTerminalUseCase,
      inject: [TerminalRegistry, TERMINAL_BROADCASTER],
      useFactory: (registry: TerminalRegistry, broadcaster: TerminalBroadcaster) =>
        new CloseTerminalUseCase(registry, broadcaster),
    },
    {
      provide: DetachTerminalUseCase,
      inject: [TerminalRegistry, TERMINAL_BROADCASTER, CLOCK],
      useFactory: (registry: TerminalRegistry, broadcaster: TerminalBroadcaster, clock: Clock) =>
        new DetachTerminalUseCase(registry, broadcaster, clock),
    },
    {
      provide: ListTerminalsUseCase,
      inject: [TERMINAL_ALLOWLIST_SOURCE, ResolveWorkspaceUseCase, TerminalRegistry, APP_CONFIG],
      useFactory: (
        allowlist: TerminalAllowlistSource,
        workspaces: ResolveWorkspaceUseCase,
        registry: TerminalRegistry,
        config: AppConfig,
      ) =>
        new ListTerminalsUseCase(
          allowlist,
          workspaces,
          registry,
          config.terminal.limits,
          config.terminal.stepUpWindowMs,
        ),
    },
    {
      provide: ShutdownTerminalsUseCase,
      inject: [TerminalRegistry, TerminalEnder],
      useFactory: (registry: TerminalRegistry, ender: TerminalEnder) =>
        new ShutdownTerminalsUseCase(registry, ender),
    },
    {
      provide: EndTerminalsForUserUseCase,
      inject: [TerminalRegistry, TerminalEnder],
      useFactory: (registry: TerminalRegistry, ender: TerminalEnder) =>
        new EndTerminalsForUserUseCase(registry, ender),
    },
    {
      provide: ReapTerminalsUseCase,
      inject: [TerminalRegistry, TerminalEnder, CLOCK, APP_CONFIG],
      useFactory: (
        registry: TerminalRegistry,
        ender: TerminalEnder,
        clock: Clock,
        config: AppConfig,
      ) =>
        new ReapTerminalsUseCase(
          registry,
          ender,
          clock,
          config.terminal.detachGraceMs,
          config.terminal.idleTtlMs,
        ),
    },
    {
      provide: TerminalReaperJob,
      inject: [ReapTerminalsUseCase, TerminalHub, LOGGER, SCHEDULER, APP_CONFIG],
      useFactory: (
        reap: ReapTerminalsUseCase,
        hub: TerminalHub,
        logger: Logger,
        scheduler: Scheduler,
        config: AppConfig,
      ) =>
        new TerminalReaperJob(
          reap,
          hub,
          logger,
          scheduler,
          config.terminal.detachGraceMs,
          config.terminal.idleTtlMs,
        ),
    },
    TerminalWatcherTracker,
    TerminalAllowlistReloadListener,
  ],
  exports: [
    TerminalRegistry,
    OpenTerminalUseCase,
    AttachTerminalUseCase,
    WriteTerminalInputUseCase,
    ResizeTerminalUseCase,
    CloseTerminalUseCase,
    DetachTerminalUseCase,
    ShutdownTerminalsUseCase,
  ],
})
export class TerminalModule {}
