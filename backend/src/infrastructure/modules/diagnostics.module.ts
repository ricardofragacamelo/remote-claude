import { Module } from '@nestjs/common';

import { RecordAuditEventUseCase } from '@application/audit';
import {
  ChangeLogLevelUseCase,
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
import type { LogLevelControl, LogStore, OperatorPolicy } from '@application/diagnostics';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { isLogLevel } from '@domain/diagnostics';
import type { Clock, IdGenerator } from '@domain/shared';
import { DiagnosticsController } from '@adapter/inbound/http/diagnostics/diagnostics.controller';
import { PinoLogLevelControl } from '@adapter/outbound/logging/pino-log-level-control';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';

/**
 * The `diagnostics` module (plan 18): the backend reading its own log back — the page, the facets,
 * the trace, the export, the live follow and the level in execution — for the operator alone.
 *
 * It asks `auth` who operates the installation and writes its two facts to `audit`; the buffer it
 * reads is the platform's, fed by the tee of the logger and by no module
 * (docs/architecture/backend/03-modules.md#diagnostics). Nobody depends on it but the gateway,
 * which hands it `diag.logs.*`.
 */
@Module({
  imports: [AuthModule, AuditModule],
  controllers: [DiagnosticsController],
  providers: [
    {
      provide: LOG_LEVEL_CONTROL,
      inject: [LOGGER, APP_CONFIG],
      useFactory: (logger: Logger, config: AppConfig): LogLevelControl =>
        new PinoLogLevelControl(logger, isLogLevel(config.logLevel) ? config.logLevel : 'info'),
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
