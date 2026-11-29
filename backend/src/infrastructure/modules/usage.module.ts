import { Module } from '@nestjs/common';

import { RecordAuditEventUseCase } from '@application/audit';
import { CLOCK, ID_GENERATOR } from '@application/shared';
import { ResolveWorkspaceUseCase } from '@application/workspace';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TRANSCRIPT_STORE } from '@application/transcript';
import type { TranscriptStore } from '@application/transcript';
import {
  AdmitTurnUseCase,
  BUDGET_ALERT_NOTIFIER,
  BUDGET_FOLDER_RESOLVER,
  BUDGET_REPOSITORY,
  BudgetPeriods,
  BudgetStatusUseCases,
  EvaluateBudgetsUseCase,
  ManageBudgetsUseCase,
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
  BudgetAlertNotifier,
  BudgetFolderResolver,
  BudgetRepository,
  ConversationTitles,
  TimeZoneCatalog,
  UsageRepository,
  UsageSettingsRepository,
} from '@application/usage';
import { TURN_ADMISSION, USAGE_RECORDER } from '@application/session';
import type { Clock, IdGenerator } from '@domain/shared';
import { UsageBudgetsController } from '@adapter/inbound/http/usage/usage-budgets.controller';
import { DrizzleBudgetRepository } from '@adapter/outbound/persistence/usage/drizzle-budget.repository';
import { BudgetFolderResolverAdapter } from '@adapter/outbound/usage/budget-folder.resolver';
import { EmitterBudgetAlerts } from '@adapter/outbound/usage/emitter-budget-alerts';
import { SessionAdmissionAdapter } from '@adapter/outbound/usage/session-admission.adapter';
import { UsageController } from '@adapter/inbound/http/usage/usage.controller';
import { DrizzleUsageRepository } from '@adapter/outbound/persistence/usage/drizzle-usage.repository';
import { DrizzleUsageSettingsRepository } from '@adapter/outbound/persistence/usage/drizzle-usage-settings.repository';
import { ConversationTitlesAdapter } from '@adapter/outbound/usage/conversation-titles.adapter';
import { SessionUsageAdapter } from '@adapter/outbound/usage/session-usage.adapter';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { UsagePurgeJob } from '../jobs/usage-purge.job';
import { BlockingBudgetsLoader } from '../jobs/blocking-budgets.loader';
import { AuditModule } from './audit.module';
import { WorkspaceModule } from './workspace.module';
import { AuthModule } from './auth.module';
import { TranscriptModule } from './transcript.module';

/**
 * Usage and cost (plan 16): the turns recorded, the reads of the screen, the export, the settings
 * and the retention. It exports the ports `session` declares towards it (`USAGE_RECORDER`), so
 * `session` imports this module and never the other way round (D-20).
 */
@Module({
  imports: [AuditModule, AuthModule, TranscriptModule, WorkspaceModule],
  controllers: [UsageController, UsageBudgetsController],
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
    { provide: BUDGET_REPOSITORY, useClass: DrizzleBudgetRepository },
    {
      provide: BUDGET_FOLDER_RESOLVER,
      inject: [ResolveWorkspaceUseCase],
      useFactory: (workspaces: ResolveWorkspaceUseCase) =>
        new BudgetFolderResolverAdapter(workspaces),
    },
    {
      provide: BUDGET_ALERT_NOTIFIER,
      inject: [EventEmitter2, LOGGER],
      useFactory: (emitter: EventEmitter2, logger: Logger) =>
        new EmitterBudgetAlerts(emitter, logger),
    },
    {
      provide: BudgetPeriods,
      inject: [BUDGET_REPOSITORY, USAGE_SETTINGS_REPOSITORY, CLOCK],
      useFactory: (budgets: BudgetRepository, settings: UsageSettingsRepository, clock: Clock) =>
        new BudgetPeriods(budgets, settings, clock),
    },
    {
      provide: EvaluateBudgetsUseCase,
      inject: [BUDGET_REPOSITORY, BudgetPeriods, BUDGET_ALERT_NOTIFIER, ID_GENERATOR, CLOCK],
      useFactory: (
        budgets: BudgetRepository,
        periods: BudgetPeriods,
        notifier: BudgetAlertNotifier,
        ids: IdGenerator,
        clock: Clock,
      ) => new EvaluateBudgetsUseCase(budgets, periods, notifier, ids, clock),
    },
    {
      provide: RecordTurnUsageUseCase,
      inject: [USAGE_REPOSITORY, EvaluateBudgetsUseCase],
      useFactory: (repository: UsageRepository, budgets: EvaluateBudgetsUseCase) =>
        new RecordTurnUsageUseCase(repository, budgets),
    },
    {
      provide: AdmitTurnUseCase,
      inject: [BUDGET_REPOSITORY, BudgetPeriods, RecordTurnUsageUseCase, CLOCK],
      useFactory: (
        budgets: BudgetRepository,
        periods: BudgetPeriods,
        recording: RecordTurnUsageUseCase,
        clock: Clock,
      ) => new AdmitTurnUseCase(budgets, periods, recording, clock),
    },
    {
      provide: ManageBudgetsUseCase,
      inject: [
        BUDGET_REPOSITORY,
        BUDGET_FOLDER_RESOLVER,
        RecordAuditEventUseCase,
        EvaluateBudgetsUseCase,
        BudgetPeriods,
        AdmitTurnUseCase,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        budgets: BudgetRepository,
        folders: BudgetFolderResolver,
        trail: RecordAuditEventUseCase,
        alerts: EvaluateBudgetsUseCase,
        periods: BudgetPeriods,
        admission: AdmitTurnUseCase,
        ids: IdGenerator,
        clock: Clock,
      ) =>
        new ManageBudgetsUseCase(budgets, folders, trail, alerts, periods, admission, ids, clock),
    },
    {
      provide: BudgetStatusUseCases,
      inject: [BUDGET_REPOSITORY, USAGE_REPOSITORY, BudgetPeriods, CLOCK],
      useFactory: (
        budgets: BudgetRepository,
        usage: UsageRepository,
        periods: BudgetPeriods,
        clock: Clock,
      ) => new BudgetStatusUseCases(budgets, usage, periods, clock),
    },
    {
      provide: TURN_ADMISSION,
      inject: [AdmitTurnUseCase, LOGGER],
      useFactory: (admission: AdmitTurnUseCase, logger: Logger) =>
        new SessionAdmissionAdapter(admission, logger),
    },
    BlockingBudgetsLoader,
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
  exports: [USAGE_RECORDER, TURN_ADMISSION, RecordTurnUsageUseCase],
})
export class UsageModule {}
