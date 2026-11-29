import { Module } from '@nestjs/common';

import { CLOCK } from '@application/shared';
import { TRANSCRIPT_STORE } from '@application/transcript';
import type { TranscriptStore } from '@application/transcript';
import {
  CONVERSATION_TITLES,
  ExportUsageUseCase,
  PurgeUsageUseCase,
  QueryUsageUseCase,
  RecordTurnUsageUseCase,
  TIME_ZONE_CATALOG,
  USAGE_REPOSITORY,
  USAGE_SETTINGS_REPOSITORY,
  UsageSettingsUseCases,
} from '@application/usage';
import type {
  ConversationTitles,
  TimeZoneCatalog,
  UsageRepository,
  UsageSettingsRepository,
} from '@application/usage';
import { USAGE_RECORDER } from '@application/session';
import type { Clock } from '@domain/shared';
import { UsageController } from '@adapter/inbound/http/usage/usage.controller';
import { DrizzleUsageRepository } from '@adapter/outbound/persistence/usage/drizzle-usage.repository';
import { DrizzleUsageSettingsRepository } from '@adapter/outbound/persistence/usage/drizzle-usage-settings.repository';
import { ConversationTitlesAdapter } from '@adapter/outbound/usage/conversation-titles.adapter';
import { SessionUsageAdapter } from '@adapter/outbound/usage/session-usage.adapter';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { UsagePurgeJob } from '../jobs/usage-purge.job';
import { AuthModule } from './auth.module';
import { TranscriptModule } from './transcript.module';

/**
 * Usage and cost (plan 16): the turns recorded, the reads of the screen, the export, the settings
 * and the retention. It exports the ports `session` declares towards it (`USAGE_RECORDER`), so
 * `session` imports this module and never the other way round (D-20).
 */
@Module({
  imports: [AuthModule, TranscriptModule],
  controllers: [UsageController],
  providers: [
    { provide: USAGE_REPOSITORY, useClass: DrizzleUsageRepository },
    DrizzleUsageSettingsRepository,
    { provide: USAGE_SETTINGS_REPOSITORY, useExisting: DrizzleUsageSettingsRepository },
    { provide: TIME_ZONE_CATALOG, useExisting: DrizzleUsageSettingsRepository },
    {
      provide: CONVERSATION_TITLES,
      inject: [TRANSCRIPT_STORE, CLOCK, LOGGER],
      useFactory: (store: TranscriptStore, clock: Clock, logger: Logger) =>
        new ConversationTitlesAdapter(store, clock, logger),
    },
    {
      provide: RecordTurnUsageUseCase,
      inject: [USAGE_REPOSITORY],
      useFactory: (repository: UsageRepository) => new RecordTurnUsageUseCase(repository),
    },
    {
      provide: QueryUsageUseCase,
      inject: [USAGE_REPOSITORY, USAGE_SETTINGS_REPOSITORY, CONVERSATION_TITLES, CLOCK],
      useFactory: (
        repository: UsageRepository,
        settings: UsageSettingsRepository,
        titles: ConversationTitles,
        clock: Clock,
      ) => new QueryUsageUseCase(repository, settings, titles, clock),
    },
    {
      provide: ExportUsageUseCase,
      inject: [USAGE_REPOSITORY, QueryUsageUseCase, CLOCK],
      useFactory: (repository: UsageRepository, queries: QueryUsageUseCase, clock: Clock) =>
        new ExportUsageUseCase(repository, queries, clock),
    },
    {
      provide: UsageSettingsUseCases,
      inject: [USAGE_SETTINGS_REPOSITORY, TIME_ZONE_CATALOG],
      useFactory: (settings: UsageSettingsRepository, zones: TimeZoneCatalog) =>
        new UsageSettingsUseCases(settings, zones),
    },
    {
      provide: PurgeUsageUseCase,
      inject: [USAGE_REPOSITORY, CLOCK],
      useFactory: (repository: UsageRepository, clock: Clock) =>
        new PurgeUsageUseCase(repository, clock),
    },
    {
      provide: USAGE_RECORDER,
      inject: [RecordTurnUsageUseCase, LOGGER],
      useFactory: (recording: RecordTurnUsageUseCase, logger: Logger) =>
        new SessionUsageAdapter(recording, logger),
    },
    UsagePurgeJob,
  ],
  exports: [USAGE_RECORDER, RecordTurnUsageUseCase],
})
export class UsageModule {}
