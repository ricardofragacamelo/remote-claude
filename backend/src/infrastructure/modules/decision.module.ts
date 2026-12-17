import { Module } from '@nestjs/common';

import {
  AnswerDecisionBatchUseCase,
  AnswerDecisionUseCase,
  CloseDecisionUseCase,
  DECISION_EVENTS,
  DECISION_REPOSITORY,
  ExpireDecisionsUseCase,
  FollowDecisionsUseCase,
  MarkDecisionSeenUseCase,
  OpenDecisionUseCase,
  PENDING_PERMISSIONS,
  ProjectPermissionsUseCase,
  PurgeDecisionsUseCase,
  ReadDecisionsUseCase,
  RemindDecisionsUseCase,
} from '@application/decision';
import type { DecisionEvents, DecisionRepository, PendingPermissions } from '@application/decision';
import { RecordAuditEventUseCase } from '@application/audit';
import { PermissionRegistry } from '@application/permission';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { DecisionController } from '@adapter/inbound/http/decision/decision.controller';
import {
  AnnounceDecisions,
  DECISION_RULE_LIFETIME_MS,
  ProjectPermissionRequests,
} from '@adapter/outbound/decision/decision.listeners';
import { EmitterDecisionEvents } from '@adapter/outbound/decision/emitter-decision.events';
import { RegistryPendingPermissions } from '@adapter/outbound/decision/registry-pending-permissions';
import { DrizzleDecisionRepository } from '@adapter/outbound/persistence/decision/drizzle-decision.repository';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { DecisionDeadlineJob, DecisionPurgeJob, DecisionReminderJob } from '../jobs/decision-jobs';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { PermissionModule } from './permission.module';

/**
 * The `decision` module: the decision box (plan 31). Of the core, not of the workflow (D-01): it
 * serves the sessions with no workflow at all — their pending requests are projected into it (D-02)
 * — and whoever opens decisions comes in through `OpenDecisionUseCase`, which this module exports and
 * nothing here imports back. `notification` hears of it on the bus.
 */
@Module({
  imports: [AuditModule, AuthModule, PermissionModule],
  controllers: [DecisionController],
  providers: [
    { provide: DECISION_REPOSITORY, useClass: DrizzleDecisionRepository },
    { provide: DECISION_EVENTS, useClass: EmitterDecisionEvents },
    {
      provide: DECISION_RULE_LIFETIME_MS,
      inject: [APP_CONFIG],
      // The permissions' configuration itself: the lifetime changes on the settings screen.
      useFactory: (config: AppConfig) => config.permission,
    },
    {
      provide: PENDING_PERMISSIONS,
      inject: [PermissionRegistry, DECISION_RULE_LIFETIME_MS],
      useFactory: (registry: PermissionRegistry, lifetime: { readonly ruleLifetimeMs: number }) =>
        new RegistryPendingPermissions(registry, lifetime),
    },
    {
      provide: OpenDecisionUseCase,
      inject: [DECISION_REPOSITORY, DECISION_EVENTS, ID_GENERATOR, CLOCK],
      useFactory: (
        decisions: DecisionRepository,
        events: DecisionEvents,
        ids: IdGenerator,
        clock: Clock,
      ) => new OpenDecisionUseCase(decisions, events, ids, clock),
    },
    {
      provide: CloseDecisionUseCase,
      inject: [DECISION_REPOSITORY, DECISION_EVENTS, CLOCK],
      useFactory: (decisions: DecisionRepository, events: DecisionEvents, clock: Clock) =>
        new CloseDecisionUseCase(events, decisions, clock),
    },
    {
      provide: AnswerDecisionUseCase,
      inject: [
        DECISION_REPOSITORY,
        PENDING_PERMISSIONS,
        DECISION_EVENTS,
        RecordAuditEventUseCase,
        CLOCK,
      ],
      useFactory: (
        decisions: DecisionRepository,
        pending: PendingPermissions,
        events: DecisionEvents,
        trail: RecordAuditEventUseCase,
        clock: Clock,
      ) => new AnswerDecisionUseCase(decisions, pending, events, trail, clock),
    },
    {
      provide: AnswerDecisionBatchUseCase,
      inject: [AnswerDecisionUseCase, DECISION_REPOSITORY],
      useFactory: (answer: AnswerDecisionUseCase, decisions: DecisionRepository) =>
        new AnswerDecisionBatchUseCase(answer, decisions),
    },
    {
      provide: ReadDecisionsUseCase,
      inject: [DECISION_REPOSITORY, PENDING_PERMISSIONS],
      useFactory: (decisions: DecisionRepository, pending: PendingPermissions) =>
        new ReadDecisionsUseCase(decisions, pending),
    },
    {
      provide: MarkDecisionSeenUseCase,
      inject: [DECISION_REPOSITORY, CLOCK],
      useFactory: (decisions: DecisionRepository, clock: Clock) =>
        new MarkDecisionSeenUseCase(decisions, clock),
    },
    {
      provide: ExpireDecisionsUseCase,
      inject: [DECISION_REPOSITORY, DECISION_EVENTS, CLOCK],
      useFactory: (decisions: DecisionRepository, events: DecisionEvents, clock: Clock) =>
        new ExpireDecisionsUseCase(decisions, events, clock),
    },
    {
      provide: RemindDecisionsUseCase,
      inject: [DECISION_REPOSITORY, DECISION_EVENTS, CLOCK, APP_CONFIG],
      useFactory: (
        decisions: DecisionRepository,
        events: DecisionEvents,
        clock: Clock,
        config: AppConfig,
      ) => new RemindDecisionsUseCase(decisions, events, clock, config.decision.reminderStepsMs),
    },
    {
      provide: PurgeDecisionsUseCase,
      inject: [DECISION_REPOSITORY, CLOCK],
      useFactory: (decisions: DecisionRepository, clock: Clock) =>
        new PurgeDecisionsUseCase(decisions, clock),
    },
    // One per process: a follow lives on a socket of this process.
    {
      provide: FollowDecisionsUseCase,
      inject: [ID_GENERATOR],
      useFactory: (ids: IdGenerator) => new FollowDecisionsUseCase(ids),
    },
    {
      provide: ProjectPermissionsUseCase,
      inject: [DECISION_EVENTS],
      useFactory: (events: DecisionEvents) => new ProjectPermissionsUseCase(events),
    },
    {
      provide: DecisionDeadlineJob,
      inject: [ExpireDecisionsUseCase, SCHEDULER, LOGGER, APP_CONFIG],
      useFactory: (
        expire: ExpireDecisionsUseCase,
        scheduler: Scheduler,
        logger: Logger,
        config: AppConfig,
      ) => new DecisionDeadlineJob(expire, scheduler, logger, config.decision.tickMs),
    },
    {
      provide: DecisionReminderJob,
      inject: [RemindDecisionsUseCase, SCHEDULER, LOGGER, APP_CONFIG],
      useFactory: (
        remind: RemindDecisionsUseCase,
        scheduler: Scheduler,
        logger: Logger,
        config: AppConfig,
      ) => new DecisionReminderJob(remind, scheduler, logger, config.decision.tickMs),
    },
    {
      provide: DecisionPurgeJob,
      inject: [PurgeDecisionsUseCase, SCHEDULER, LOGGER],
      useFactory: (purge: PurgeDecisionsUseCase, scheduler: Scheduler, logger: Logger) =>
        new DecisionPurgeJob(purge, scheduler, logger),
    },
    ProjectPermissionRequests,
    AnnounceDecisions,
  ],
  exports: [
    OpenDecisionUseCase,
    CloseDecisionUseCase,
    FollowDecisionsUseCase,
    ReadDecisionsUseCase,
  ],
})
export class DecisionModule {}
