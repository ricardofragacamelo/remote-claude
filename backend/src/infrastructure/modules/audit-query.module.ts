import { Module } from '@nestjs/common';

import {
  AUDIT_EVENT_READER,
  AUDIT_FEED,
  AUDIT_INVOCATION_READER,
  AUDIT_TRAIL_READER,
  AUDIT_VIEW_STORE,
  ExportAuditUseCase,
  FollowAuditUseCase,
  ManageAuditViewsUseCase,
  CONVERSATION_TITLE_LOOKUP,
  DEVICE_NAME_LOOKUP,
  LIVE_SESSION_LOOKUP,
  QueryAuditDetailUseCase,
  QueryAuditEventsUseCase,
  QueryAuditSummaryUseCase,
  QueryAuditTimelineUseCase,
  QueryAuditTrailUseCase,
  QueryDeviceHistoryUseCase,
  RecordAuditEventUseCase,
} from '@application/audit';
import type {
  AuditEventReader,
  AuditFeed,
  AuditViewStore,
  AuditInvocationReader,
  AuditTrailReader,
  ConversationTitleLookup,
  DeviceNameLookup,
  LiveSessionLookup,
} from '@application/audit';
import { GetDeviceUseCase } from '@application/auth';
import { CLOCK, ID_GENERATOR } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { ToolClassifiers } from '@application/engine';
import { AuditController } from '@adapter/inbound/http/audit/audit.controller';
import { AuditEventsController } from '@adapter/inbound/http/audit/audit-events.controller';
import { AuditExportController } from '@adapter/inbound/http/audit/audit-export.controller';
import { AuditTimelineController } from '@adapter/inbound/http/audit/audit-timeline.controller';
import { AuditViewsController } from '@adapter/inbound/http/audit/audit-views.controller';
import {
  AuthDeviceNameLookup,
  RegistryLiveSessionLookup,
  TranscriptConversationTitleLookup,
} from '@adapter/outbound/audit/audit-lookups.adapter';
import { DrizzleAuditInvocationReader } from '@adapter/outbound/persistence/audit/drizzle-audit-invocation.reader';
import { DeviceHistoryController } from '@adapter/inbound/http/devices/device-history.controller';
import { DrizzleAuditEventReader } from '@adapter/outbound/persistence/audit/drizzle-audit-event.reader';
import { DrizzleAuditTrailReader } from '@adapter/outbound/persistence/audit/drizzle-audit-trail.reader';
import { DrizzleAuditViewStore } from '@adapter/outbound/persistence/audit/drizzle-audit-view.store';
import { AuditModule } from './audit.module';
import { AuthModule } from './auth.module';
import { PermissionModule } from './permission.module';
import { SessionRegistryModule } from './session-registry.module';
import { TranscriptModule } from './transcript.module';
import { engineToolClassifierProviders } from './engines';

/**
 * The read side of `audit`: the query of the trail and of the account facts, the views a person saved
 * of it, and the live trail.
 *
 * A module of its own rather than more providers in {@link import('./audit.module').AuditModule},
 * for two reasons that are the same rule seen twice:
 *
 * - `audit` is **write-only** to every other module. Everybody imports `AuditModule` to write,
 *   and a reader provided there would be one import away from every flow that writes. Here it is
 *   provided to exactly one consumer — the query — and exported to none
 *   (docs/architecture/backend/03-modules.md#audit);
 * - the route needs `AuthModule` for its guard, and `AuthModule` imports `AuditModule` to record a
 *   device's approval. Putting the route there would be a cycle; putting it here is a leaf.
 */
@Module({
  // The reading of the trail asks `session` what is live and `transcript` for a title (plan 14,
  // B-02) — read-only, here and nowhere that writes to the trail (S-71).
  // `AuditModule` for the feed only: the live trail hears that a line was written (plan 14, D-12).
  imports: [AuditModule, AuthModule, SessionRegistryModule, PermissionModule, TranscriptModule],
  controllers: [
    AuditController,
    AuditEventsController,
    AuditTimelineController,
    AuditViewsController,
    AuditExportController,
    DeviceHistoryController,
  ],
  providers: [
    { provide: AUDIT_TRAIL_READER, useClass: DrizzleAuditTrailReader },
    { provide: AUDIT_EVENT_READER, useClass: DrizzleAuditEventReader },
    { provide: AUDIT_INVOCATION_READER, useClass: DrizzleAuditInvocationReader },
    { provide: LIVE_SESSION_LOOKUP, useClass: RegistryLiveSessionLookup },
    { provide: CONVERSATION_TITLE_LOOKUP, useClass: TranscriptConversationTitleLookup },
    { provide: DEVICE_NAME_LOOKUP, useClass: AuthDeviceNameLookup },
    { provide: AUDIT_VIEW_STORE, useClass: DrizzleAuditViewStore },
    {
      provide: ManageAuditViewsUseCase,
      inject: [AUDIT_VIEW_STORE, ID_GENERATOR, CLOCK],
      useFactory: (store: AuditViewStore, ids: IdGenerator, clock: Clock) =>
        new ManageAuditViewsUseCase(store, ids, clock),
    },
    {
      // The trail as a file (plan 14, B-31, ADR-026): it writes `audit.exported` through the
      // writer `AuditModule` exports — the one use case of this module that writes to the trail.
      provide: ExportAuditUseCase,
      inject: [
        AUDIT_INVOCATION_READER,
        AUDIT_TRAIL_READER,
        ToolClassifiers,
        LIVE_SESSION_LOOKUP,
        RecordAuditEventUseCase,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        reader: AuditInvocationReader,
        trail: AuditTrailReader,
        classifiers: ToolClassifiers,
        live: LiveSessionLookup,
        facts: RecordAuditEventUseCase,
        ids: IdGenerator,
        clock: Clock,
      ) => new ExportAuditUseCase({ reader, trail, classifiers, live, facts, ids, clock }),
    },
    {
      // The live trail (plan 14, B-24): exported to the gateway, which follows on the socket.
      provide: FollowAuditUseCase,
      inject: [AUDIT_INVOCATION_READER, AUDIT_FEED, ID_GENERATOR],
      useFactory: (reader: AuditInvocationReader, feed: AuditFeed, ids: IdGenerator) =>
        new FollowAuditUseCase(reader, feed, ids),
    },
    {
      provide: QueryAuditTimelineUseCase,
      inject: [AUDIT_INVOCATION_READER, AUDIT_TRAIL_READER, ToolClassifiers, LIVE_SESSION_LOOKUP],
      useFactory: (
        invocations: AuditInvocationReader,
        trail: AuditTrailReader,
        classifiers: ToolClassifiers,
        live: LiveSessionLookup,
      ) => new QueryAuditTimelineUseCase(invocations, trail, classifiers, live),
    },
    {
      provide: QueryAuditDetailUseCase,
      inject: [AUDIT_INVOCATION_READER, ToolClassifiers, LIVE_SESSION_LOOKUP, DEVICE_NAME_LOOKUP],
      useFactory: (
        invocations: AuditInvocationReader,
        classifiers: ToolClassifiers,
        live: LiveSessionLookup,
        devices: DeviceNameLookup,
      ) => new QueryAuditDetailUseCase(invocations, classifiers, live, devices),
    },
    {
      provide: QueryAuditSummaryUseCase,
      inject: [
        AUDIT_INVOCATION_READER,
        AUDIT_TRAIL_READER,
        ToolClassifiers,
        LIVE_SESSION_LOOKUP,
        CONVERSATION_TITLE_LOOKUP,
      ],
      useFactory: (
        invocations: AuditInvocationReader,
        trail: AuditTrailReader,
        classifiers: ToolClassifiers,
        live: LiveSessionLookup,
        titles: ConversationTitleLookup,
      ) => new QueryAuditSummaryUseCase(invocations, trail, classifiers, live, titles),
    },
    {
      provide: QueryAuditEventsUseCase,
      inject: [AUDIT_EVENT_READER],
      useFactory: (reader: AuditEventReader) => new QueryAuditEventsUseCase(reader),
    },
    ...engineToolClassifierProviders,
    {
      provide: QueryAuditTrailUseCase,
      inject: [AUDIT_TRAIL_READER, ToolClassifiers],
      useFactory: (reader: AuditTrailReader, classifiers: ToolClassifiers) =>
        new QueryAuditTrailUseCase(reader, classifiers),
    },
    {
      // A device's history (plan 17, B-13): `auth` answers whether the device is the caller's, the
      // two read ports answer what the trail knows about it.
      provide: QueryDeviceHistoryUseCase,
      inject: [GetDeviceUseCase, AUDIT_EVENT_READER, QueryAuditTrailUseCase],
      useFactory: (
        devices: GetDeviceUseCase,
        events: AuditEventReader,
        trail: QueryAuditTrailUseCase,
      ) =>
        new QueryDeviceHistoryUseCase(
          async (userId, deviceId) => (await devices.execute(userId, deviceId)).device,
          events,
          trail,
        ),
    },
  ],
  // The follow only — it reads through the query's own reader, scoped by its caller; no reader leaves.
  exports: [FollowAuditUseCase],
})
export class AuditQueryModule {}
