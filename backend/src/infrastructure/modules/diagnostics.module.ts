import { Module } from '@nestjs/common';
import type pg from 'pg';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  ALLOWLIST_INSPECTOR,
  AUDIT_PURGE_STATUS,
  ChangeLogLevelUseCase,
  ENGINE_HEALTH_EXTENSIONS,
  GATEWAY_CENSUS,
  HEALTH_CHECKS,
  IDENTITY_PROBE,
  RunHealthChecksUseCase,
  SESSION_CENSUS,
  WORKFLOW_CENSUS,
  ExportLogsUseCase,
  FollowLogsUseCase,
  LOG_FOLLOW_FRAMES_PER_SECOND,
  LOG_FOLLOW_LINES_PER_FRAME,
  LOG_FOLLOW_SCAN_PER_LOOK,
  LOG_LEVEL_CONTROL,
  LOG_STORE,
  LogReading,
  OPERATOR_POLICY,
  QueryLogsUseCase,
  ReadCapabilitiesUseCase,
} from '@application/diagnostics';
import type {
  AllowlistInspector,
  AuditPurgeStatus,
  EngineHealthExtension,
  GatewayCensus,
  HealthCheck,
  IdentityProbe,
  LogLevelControl,
  LogStore,
  OperatorPolicy,
  SessionCensus,
  WorkflowCensus,
  MailConfiguration,
} from '@application/diagnostics';
import { FolderWatches } from '@application/files';
import { DATABASE_PROBE } from '@application/health';
import type { DatabaseProbe } from '@application/health';
import { EngineRegistry, SessionRegistry } from '@application/session';
import { TERMINAL_ALLOWLIST_SOURCE, TerminalRegistry } from '@application/terminal';
import type { TerminalAllowlistSource } from '@application/terminal';
import { PUSH_READINESS } from '@application/auth';
import type { PushReadiness } from '@application/auth';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { DiagnosticsController } from '@adapter/inbound/http/diagnostics/diagnostics.controller';
import { HealthReportController } from '@adapter/inbound/http/diagnostics/health-report.controller';
import { AllowlistHealthCheck, IdentityHealthCheck } from '@adapter/outbound/health/access.checks';
import {
  DatabaseHealthCheck,
  MigrationsHealthCheck,
} from '@adapter/outbound/health/database.check';
import { EngineHealthCheck } from '@adapter/outbound/health/engines.check';
import { LogBufferHealthCheck, LogLevelHealthCheck } from '@adapter/outbound/health/log.checks';
import { nodeProcessReader, ProcessHealthCheck } from '@adapter/outbound/health/process.check';
import { ResourceGaugeHealthCheck } from '@adapter/outbound/health/resource-gauge.check';
import { WORKFLOW_RUN_REPOSITORY, RunImport, WorkflowExchange } from '@application/workflow';
import type { WorkflowRunRepository } from '@application/workflow';
import { FolderWatchesGauge, TerminalsGauge } from '@adapter/outbound/health/resource.gauges';
import { WorkflowsHealthCheck } from '@adapter/outbound/health/workflows.check';
import { LoggingAdmissionObserver } from '@adapter/outbound/workflow/workflow-observers';
import {
  GatewayHealthCheck,
  MailHealthCheck,
  PushHealthCheck,
  SessionsHealthCheck,
} from '@adapter/outbound/health/runtime.checks';
import {
  AuditHealthCheck,
  DiskHealthCheck,
  nodeDiskSpace,
} from '@adapter/outbound/health/storage.checks';
import { PinoLogLevelControl } from '@adapter/outbound/logging/pino-log-level-control';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { PoolMigrationLedger } from '../database/migration-ledger';
import { DATABASE_POOL } from '../database/database.tokens';
import { LogTee } from '../logging/log-tee';
import { ConnectionRegistry } from '../websocket/connection-registry';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { EngineProbeModule, engineHealthProviders } from './engines';
import { FilesModule } from './files.module';
import { HealthModule } from './health.module';
import { MAIL_READINESS, MailModule } from './mail.module';
import { SessionModule } from './session.module';
import { TerminalModule } from './terminal.module';
import { WebsocketModule } from './websocket.module';
import { WorkflowModule } from './workflow.module';
import { WorkspaceModule } from './workspace.module';

/**
 * The `diagnostics` module (plan 18): the backend reading its own log back — the page, the facets,
 * the trace, the export, the live follow and the level in execution — for the operator alone.
 *
 * It asks `auth` who operates the installation and writes its two facts to `audit`; the buffer it
 * reads is the platform's, fed by the tee of the logger and by no module
 * (docs/architecture/backend/03-modules.md#diagnostics). Nobody depends on it but the gateway,
 * which hands it `diag.logs.*`.
 */
/**
 * The conversations of runs parked waiting for a person (plan 34, B-26, S-160): the runs that wait,
 * read whole, and the steps of theirs that parked.
 */
async function parkedConversations(runs: WorkflowRunRepository) {
  const waiting = (await runs.activeRuns()).filter((run) => run.status !== 'queued');
  const found = [];
  for (const head of waiting) {
    const run = await runs.read(head.id, null);
    for (const entry of run?.steps ?? []) {
      const parked = entry.output?.['parked'] as
        { since: string; interaction: { kind: string } } | undefined;
      if (entry.status === 'waiting' && parked !== undefined) {
        found.push({
          userId: head.userId,
          runId: head.id,
          item: entry.item?.index ?? null,
          since: parked.since,
          kind: parked.interaction.kind,
        });
      }
    }
  }
  return found;
}

@Module({
  imports: [
    AuthModule,
    AuditModule,
    EngineProbeModule,
    FilesModule,
    HealthModule,
    MailModule,
    SessionModule,
    TerminalModule,
    WebsocketModule,
    WorkflowModule,
    WorkspaceModule,
  ],
  controllers: [DiagnosticsController, HealthReportController],
  providers: [
    ...engineHealthProviders,
    {
      provide: SESSION_CENSUS,
      inject: [SessionRegistry, APP_CONFIG],
      // Getters: both follow the settings screen (ADR-033).
      useFactory: (sessions: SessionRegistry, config: AppConfig): SessionCensus => ({
        get capacity() {
          return sessions.capacity;
        },
        get perSessionBytes() {
          return config.session.capacity.perSessionBytes;
        },
        size: () => sessions.size,
        owners: () => sessions.listed().map((entry) => entry.session.ownerId.value),
      }),
    },
    { provide: GATEWAY_CENSUS, useExisting: ConnectionRegistry },
    {
      provide: WORKFLOW_CENSUS,
      inject: [WORKFLOW_RUN_REPOSITORY, LoggingAdmissionObserver, WorkflowExchange, RunImport],
      useFactory: (
        runs: WorkflowRunRepository,
        admission: LoggingAdmissionObserver,
        exchange: WorkflowExchange,
        runImports: RunImport,
      ): WorkflowCensus => ({
        census: async () => ({
          active: (await runs.activeRuns()).map((run) => ({
            userId: run.userId,
            status: run.status,
          })),
          parked: await parkedConversations(runs),
          discards: admission.discards(),
          recent: admission.recentDiscards(),
          refusedImports: [
            ...exchange.recentRefusals().map((refusal) => ({
              ...refusal,
              at: refusal.at.toISOString(),
            })),
            // The imports of runs refused (plan 33, B-18): the code and the size, never a content.
            ...runImports.recentRefusals().map((refusal) => ({
              userId: refusal.userId,
              from: 'runs',
              reason: refusal.code,
              bytes: refusal.bytes,
              at: refusal.at.toISOString(),
            })),
          ],
        }),
      }),
    },
    {
      // Every check of the installation (plan 18, B-25…B-27): the core's, one per enabled engine
      // with what its extension adds, and the gauges of the modules that hold something open.
      provide: HEALTH_CHECKS,
      inject: [
        DATABASE_PROBE,
        DATABASE_POOL,
        ALLOWLIST_INSPECTOR,
        IDENTITY_PROBE,
        SESSION_CENSUS,
        GATEWAY_CENSUS,
        PUSH_READINESS,
        LOG_STORE,
        LogTee,
        ChangeLogLevelUseCase,
        AUDIT_PURGE_STATUS,
        FolderWatches,
        TerminalRegistry,
        TERMINAL_ALLOWLIST_SOURCE,
        EngineRegistry,
        ENGINE_HEALTH_EXTENSIONS,
        CLOCK,
        APP_CONFIG,
        WORKFLOW_CENSUS,
        MAIL_READINESS,
      ],
      useFactory: async (
        database: DatabaseProbe,
        pool: pg.Pool,
        allowlist: AllowlistInspector,
        identity: IdentityProbe,
        sessions: SessionCensus,
        gateway: GatewayCensus,
        push: PushReadiness,
        store: LogStore,
        tee: LogTee,
        levels: ChangeLogLevelUseCase,
        purge: AuditPurgeStatus,
        watches: FolderWatches,
        terminals: TerminalRegistry,
        terminalAllowlist: TerminalAllowlistSource,
        engines: EngineRegistry,
        extensions: readonly EngineHealthExtension[],
        clock: Clock,
        config: AppConfig,
        workflows: WorkflowCensus,
        mail: MailConfiguration,
      ): Promise<readonly HealthCheck[]> => [
        new ProcessHealthCheck(nodeProcessReader()),
        new DatabaseHealthCheck(database),
        new MigrationsHealthCheck(new PoolMigrationLedger(pool)),
        new AllowlistHealthCheck(allowlist),
        new IdentityHealthCheck(identity),
        new SessionsHealthCheck(sessions),
        new GatewayHealthCheck(gateway),
        new PushHealthCheck(push),
        new MailHealthCheck(mail),
        new LogBufferHealthCheck(store, tee, clock),
        new LogLevelHealthCheck(levels, clock, config.diagnostics.levelElevatedWarnMinutes),
        new DiskHealthCheck(nodeDiskSpace, config.checkpoints.directory),
        new AuditHealthCheck(purge),
        ...(await engineChecks(engines, extensions)),
        new ResourceGaugeHealthCheck(new FolderWatchesGauge(watches)),
        new ResourceGaugeHealthCheck(new TerminalsGauge(terminals, terminalAllowlist)),
        new WorkflowsHealthCheck(workflows),
      ],
    },
    {
      // The executor: what a check that crashed or ran out of time was is said here, at `warn`.
      provide: RunHealthChecksUseCase,
      inject: [HEALTH_CHECKS, OPERATOR_POLICY, CLOCK, SCHEDULER, LOGGER],
      useFactory: (
        checks: readonly HealthCheck[],
        operators: OperatorPolicy,
        clock: Clock,
        scheduler: Scheduler,
        logger: Logger,
      ) =>
        new RunHealthChecksUseCase(checks, operators, clock, scheduler, {
          crashed: (check, error) => {
            logger.warn(
              { op: 'diagnostics.health', layer: 'application', check, err: error },
              'a check of the installation crashed; its item says so and the report went out',
            );
          },
          timedOut: (check, timeoutMs) => {
            logger.warn(
              { op: 'diagnostics.health', layer: 'application', check, timeoutMs },
              'a check of the installation did not answer in time',
            );
          },
        }),
    },
    {
      provide: LOG_LEVEL_CONTROL,
      inject: [LOGGER, APP_CONFIG],
      useFactory: (logger: Logger, config: AppConfig): LogLevelControl =>
        new PinoLogLevelControl(logger, config),
    },
    {
      provide: LogReading,
      inject: [LOG_STORE, OPERATOR_POLICY],
      useFactory: (store: LogStore, operators: OperatorPolicy) => new LogReading(store, operators),
    },
    {
      provide: QueryLogsUseCase,
      inject: [LogReading],
      useFactory: (reading: LogReading) => new QueryLogsUseCase(reading),
    },
    {
      provide: ExportLogsUseCase,
      inject: [LogReading, RecordAuditEventUseCase, CLOCK],
      useFactory: (reading: LogReading, trail: RecordAuditEventUseCase, clock: Clock) =>
        new ExportLogsUseCase(reading, trail, clock),
    },
    {
      provide: ChangeLogLevelUseCase,
      inject: [LogReading, LOG_LEVEL_CONTROL, RecordAuditEventUseCase, CLOCK],
      useFactory: (
        reading: LogReading,
        control: LogLevelControl,
        trail: RecordAuditEventUseCase,
        clock: Clock,
      ) => new ChangeLogLevelUseCase(reading, control, trail, clock),
    },
    {
      provide: ReadCapabilitiesUseCase,
      inject: [OPERATOR_POLICY, LOG_STORE, ChangeLogLevelUseCase],
      useFactory: (operators: OperatorPolicy, store: LogStore, levels: ChangeLogLevelUseCase) =>
        new ReadCapabilitiesUseCase(operators, store, levels),
    },
    {
      // The live follow (B-36): what fails in a look is logged here, at `warn` — the follow's id,
      // never a line.
      provide: FollowLogsUseCase,
      inject: [LogReading, SCHEDULER, CLOCK, ID_GENERATOR, APP_CONFIG, LOGGER],
      useFactory: (
        reading: LogReading,
        scheduler: Scheduler,
        clock: Clock,
        ids: IdGenerator,
        config: AppConfig,
        logger: Logger,
      ) =>
        new FollowLogsUseCase(
          reading,
          scheduler,
          clock,
          ids,
          {
            ...config.diagnostics.follow,
            linesPerFrame: LOG_FOLLOW_LINES_PER_FRAME,
            framesPerSecond: LOG_FOLLOW_FRAMES_PER_SECOND,
            scanPerLook: LOG_FOLLOW_SCAN_PER_LOOK,
          },
          {
            failed: (followId, error) => {
              logger.warn(
                { op: 'diag.logs.follow', layer: 'application', followId, err: error },
                'a look at a follow of the log failed; the next one tries again',
              );
            },
          },
        ),
    },
  ],
  // The follower, for the gateway; the level, for the health of the installation (F3).
  exports: [FollowLogsUseCase, ChangeLogLevelUseCase],
})
export class DiagnosticsModule {}

/**
 * One item per enabled engine, from `describe()`, with its extension's login and words for what to
 * do; and the checks only an extension has — of the engines enabled here, never of one that is off.
 */
async function engineChecks(
  engines: EngineRegistry,
  extensions: readonly EngineHealthExtension[],
): Promise<readonly HealthCheck[]> {
  const descriptions = await engines.describeAll();

  return engines.all.flatMap((port, index) => {
    const engine = { id: port.engine.value, displayName: descriptions[index]?.displayName ?? '' };
    const extension = extensions.find((each) => each.engine === engine.id) ?? null;

    return [new EngineHealthCheck(port, engine, extension), ...(extension?.checks ?? [])];
  });
}
