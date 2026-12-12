import { NotificationWorkflowNotifier } from '@adapter/outbound/notification/workflow-notifier.adapter';
import { Module } from '@nestjs/common';

import {
  DEFAULT_ENGINE_NAME,
  DeleteNotificationsUseCase,
  ListNotificationsUseCase,
  MarkNotificationsReadUseCase,
  NOTIFICATION_HISTORY_REPOSITORY,
  NotificationRegistry,
  NotifyBudgetAlertUseCase,
  NotifyWorkflowRunUseCase,
  NotifyDecisionUseCase,
  NotifyDeviceApprovedUseCase,
  NotifyPermissionUseCase,
  PurgeNotificationsUseCase,
  PUSH_AUDIENCE,
  PUSH_OUTCOMES,
  PUSH_SENDER,
  PUSH_TOKEN_REGISTRY,
  PushDispatcher,
  RecordNotificationUseCase,
  SendTestPushUseCase,
  TestPushThrottle,
} from '@application/notification';
import type {
  DefaultEngineName,
  NotificationHistoryRepository,
  PushAudience,
  PushOutcomes,
  PushSender,
  PushTokenRegistry,
} from '@application/notification';
import { RecordAuditEventUseCase } from '@application/audit';
import { GetDeviceUseCase, PUSH_READINESS } from '@application/auth';
import type { PushReadiness } from '@application/auth';
import { CLOCK, ID_GENERATOR, SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { PushMessage } from '@domain/notification';
import type { PushTarget } from '@domain/notification';
import type { Clock, IdGenerator } from '@domain/shared';
import { DeviceTestPushController } from '@adapter/inbound/http/devices/device-test-push.controller';
import { NotificationController } from '@adapter/inbound/http/notification/notification.controller';
import { DrizzleNotificationHistoryRepository } from '@adapter/outbound/persistence/notification/drizzle-notification-history.repository';
import {
  CancelOnPermissionResolved,
  NotifyOnPermissionRequested,
} from '@adapter/outbound/notification/permission-notification.listeners';
import { NotifyOnDeviceApproved } from '@adapter/outbound/notification/device-notification.listener';
import { PushOnBudgetAlert } from '@adapter/outbound/notification/budget-alert.listener';
import { NotifyOnDecision } from '@adapter/outbound/notification/decision-notification.listener';
import {
  NotifyOnWorkflowRun,
  WatchersRunAudience,
} from '@adapter/outbound/notification/workflow-run-notice.listener';
import { RegistryDefaultEngineName } from '@adapter/outbound/notification/registry-default-engine.name';
import { RegistryPushAudience } from '@adapter/outbound/notification/registry-push.audience';
import { RepositoryPushTokenRegistry } from '@adapter/outbound/notification/repository-push-token.registry';
import { RepositoryPushOutcomes } from '@adapter/outbound/notification/repository-push.outcomes';
import { HttpPushSender } from '@adapter/outbound/push/http-push.adapter';
import { PushAccessTokenCache } from '@adapter/outbound/push/push-access-token.cache';
import { PUSH_ACCESS_TOKENS, PUSH_TEXT } from '@adapter/outbound/push/push.tokens';
import { loggingRetryReporter } from '@adapter/outbound/push/push-retry.reporter';
import { PushTranslator } from '@shared/i18n/push-translator';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { NotificationRetentionJob } from '../jobs/notification-retention.job';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { SessionModule } from './session.module';
import { WebsocketModule } from './websocket.module';
import { WorkflowModule } from './workflow.module';

/**
 * The `notification` module: how somebody who is not at the browser finds out — and the history of
 * the web's notification centre, kept on the server so it follows the user (plan 06, B-40).
 *
 * It decides **how** to notify; **whether** anything deserves notifying is `permission`'s, and it
 * says so on the internal bus rather than by calling anybody
 * (docs/architecture/backend/03-modules.md#notification).
 *
 * The registry is a singleton with the process, like the permission registry and for the same
 * reason: what it holds is about questions that are open right now, and none of that survives a
 * restart.
 *
 * Nothing here exports anything. Every other module reaches this one through the bus, and a
 * module that exported its use case would be inviting the direct call the bus exists to prevent.
 * The history is reached by its own routes, by the client, and by nothing else — and so is the
 * device's test notification (plan 17, B-12), whose route sits under `/devices` but is served here.
 */
@Module({
  imports: [AuditModule, AuthModule, SessionModule, WebsocketModule, WorkflowModule],
  controllers: [NotificationController, DeviceTestPushController],
  providers: [
    { provide: DEFAULT_ENGINE_NAME, useClass: RegistryDefaultEngineName },
    { provide: NOTIFICATION_HISTORY_REPOSITORY, useClass: DrizzleNotificationHistoryRepository },
    {
      provide: RecordNotificationUseCase,
      inject: [NOTIFICATION_HISTORY_REPOSITORY, CLOCK, ID_GENERATOR],
      useFactory: (history: NotificationHistoryRepository, clock: Clock, ids: IdGenerator) =>
        new RecordNotificationUseCase(history, clock, ids),
    },
    {
      provide: ListNotificationsUseCase,
      inject: [NOTIFICATION_HISTORY_REPOSITORY],
      useFactory: (history: NotificationHistoryRepository) => new ListNotificationsUseCase(history),
    },
    {
      provide: MarkNotificationsReadUseCase,
      inject: [NOTIFICATION_HISTORY_REPOSITORY, CLOCK],
      useFactory: (history: NotificationHistoryRepository, clock: Clock) =>
        new MarkNotificationsReadUseCase(history, clock),
    },
    {
      provide: DeleteNotificationsUseCase,
      inject: [NOTIFICATION_HISTORY_REPOSITORY],
      useFactory: (history: NotificationHistoryRepository) =>
        new DeleteNotificationsUseCase(history),
    },
    {
      provide: PurgeNotificationsUseCase,
      inject: [NOTIFICATION_HISTORY_REPOSITORY, CLOCK],
      useFactory: (history: NotificationHistoryRepository, clock: Clock) =>
        new PurgeNotificationsUseCase(history, clock),
    },
    {
      provide: NotificationRetentionJob,
      inject: [PurgeNotificationsUseCase, SCHEDULER, LOGGER],
      useFactory: (purge: PurgeNotificationsUseCase, scheduler: Scheduler, logger: Logger) =>
        new NotificationRetentionJob(purge, scheduler, logger),
    },
    { provide: PUSH_AUDIENCE, useClass: RegistryPushAudience },
    { provide: PUSH_TOKEN_REGISTRY, useClass: RepositoryPushTokenRegistry },
    // Every push's outcome, back on the device it was for (plan 17, D-05).
    { provide: PUSH_OUTCOMES, useClass: RepositoryPushOutcomes },
    { provide: PUSH_TEXT, useFactory: () => new PushTranslator() },
    {
      provide: PUSH_ACCESS_TOKENS,
      inject: [APP_CONFIG, CLOCK],
      useFactory: (config: AppConfig, clock: Clock) =>
        new PushAccessTokenCache(config.push.scope, clock),
    },
    { provide: PUSH_SENDER, useClass: HttpPushSender },
    { provide: NotificationRegistry, useFactory: () => new NotificationRegistry() },
    {
      // One per process, like the registry: `stop` has to find the retries of a request whoever
      // armed them.
      provide: PushDispatcher,
      inject: [PUSH_SENDER, SCHEDULER, CLOCK, LOGGER, PUSH_OUTCOMES],
      useFactory: (
        sender: PushSender,
        scheduler: Scheduler,
        clock: Clock,
        logger: Logger,
        outcomes: PushOutcomes,
      ) => new PushDispatcher(sender, scheduler, clock, loggingRetryReporter(logger), outcomes),
    },
    {
      provide: NotifyPermissionUseCase,
      inject: [
        PUSH_AUDIENCE,
        PushDispatcher,
        PUSH_TOKEN_REGISTRY,
        NotificationRegistry,
        DEFAULT_ENGINE_NAME,
      ],
      useFactory: async (
        audience: PushAudience,
        dispatcher: PushDispatcher,
        tokens: PushTokenRegistry,
        registry: NotificationRegistry,
        engineName: DefaultEngineName,
      ) => {
        // Read once, at composition: the installation's engines do not change while it runs, and
        // a push is not the place to spend a lookup it does not need (plan 28, B-41).
        const agent = await engineName.read();

        return new NotifyPermissionUseCase(
          audience,
          dispatcher,
          tokens,
          registry,
          (target, command) =>
            // Composed here, where both halves are in scope: the domain owns what a message may
            // carry, and the adapter owns the words. The use case owns neither, which is what
            // keeps the tool's **input** out of the payload by construction.
            permissionMessage(target, command, agent),
        );
      },
    },
    {
      // The decisions of the box (plan 31, B-10): the same dispatcher and registry as a permission.
      provide: NotifyDecisionUseCase,
      inject: [PUSH_AUDIENCE, PushDispatcher, PUSH_TOKEN_REGISTRY, NotificationRegistry],
      useFactory: (
        audience: PushAudience,
        dispatcher: PushDispatcher,
        tokens: PushTokenRegistry,
        registry: NotificationRegistry,
      ) => new NotifyDecisionUseCase(audience, dispatcher, tokens, registry),
    },
    WatchersRunAudience,
    {
      provide: NotifyWorkflowRunUseCase,
      inject: [
        RecordNotificationUseCase,
        PUSH_AUDIENCE,
        WatchersRunAudience,
        PushDispatcher,
        PUSH_TOKEN_REGISTRY,
      ],
      useFactory: (
        record: RecordNotificationUseCase,
        audience: PushAudience,
        watchers: WatchersRunAudience,
        dispatcher: PushDispatcher,
        tokens: PushTokenRegistry,
      ) => new NotifyWorkflowRunUseCase(record, audience, watchers, dispatcher, tokens),
    },
    NotifyOnWorkflowRun,
    NotificationWorkflowNotifier,
    {
      provide: NotifyBudgetAlertUseCase,
      inject: [PUSH_AUDIENCE, PUSH_SENDER, PUSH_OUTCOMES],
      useFactory: (audience: PushAudience, sender: PushSender, outcomes: PushOutcomes) =>
        new NotifyBudgetAlertUseCase(audience, sender, outcomes),
    },
    {
      provide: NotifyDeviceApprovedUseCase,
      inject: [PUSH_SENDER, PUSH_TOKEN_REGISTRY, PUSH_OUTCOMES],
      useFactory: (sender: PushSender, tokens: PushTokenRegistry, outcomes: PushOutcomes) =>
        new NotifyDeviceApprovedUseCase(sender, tokens, outcomes),
    },
    // One per process: the limit is per device, and two instances would each let a test through.
    { provide: TestPushThrottle, useFactory: () => new TestPushThrottle() },
    {
      // "Does a notification reach this phone?" (plan 17, B-12) — one attempt, awaited, audited.
      provide: SendTestPushUseCase,
      inject: [
        PUSH_READINESS,
        GetDeviceUseCase,
        TestPushThrottle,
        PUSH_SENDER,
        PUSH_OUTCOMES,
        PUSH_TOKEN_REGISTRY,
        RecordAuditEventUseCase,
        CLOCK,
      ],
      useFactory: (
        readiness: PushReadiness,
        devices: GetDeviceUseCase,
        throttle: TestPushThrottle,
        sender: PushSender,
        outcomes: PushOutcomes,
        tokens: PushTokenRegistry,
        trail: RecordAuditEventUseCase,
        clock: Clock,
      ) =>
        new SendTestPushUseCase(
          readiness,
          devices,
          throttle,
          sender,
          outcomes,
          tokens,
          trail,
          clock,
        ),
    },
    NotifyOnPermissionRequested,
    CancelOnPermissionResolved,
    NotifyOnDeviceApproved,
    PushOnBudgetAlert,
    NotifyOnDecision,
  ],
})
export class NotificationModule {}

/**
 * One question, as a message for one device. The tool's name interpolates; nothing else does —
 * `agent` is the installation's default engine, the word every push names itself after (B-41).
 */
function permissionMessage(
  target: PushTarget,
  command: {
    readonly sessionId: string;
    readonly requestId: string;
    readonly expiresAt: Date;
    readonly toolName: string;
    readonly question: boolean;
    readonly handedOver?: boolean;
  },
  agent: string,
): PushMessage {
  const reference = {
    sessionId: command.sessionId,
    requestId: command.requestId,
    expiresAt: command.expiresAt.toISOString(),
  };

  // A question says nothing of itself, not even the tool's name (plan 24, D-22); one a workflow
  // handed back says that, and nothing more (plan 35, B-07).
  if (command.handedOver === true) {
    return PushMessage.questionHandedOver(target, reference, { agent });
  }
  return command.question
    ? PushMessage.questionAsked(target, reference, { agent })
    : PushMessage.permissionRequested(target, reference, { agent, toolName: command.toolName });
}
