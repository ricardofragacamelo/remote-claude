import { Module } from '@nestjs/common';

import {
  AUDIT_EVENT_READER,
  AUDIT_TRAIL_READER,
  QueryAuditEventsUseCase,
  QueryAuditTrailUseCase,
  QueryDeviceHistoryUseCase,
} from '@application/audit';
import type { AuditEventReader, AuditTrailReader } from '@application/audit';
import { GetDeviceUseCase } from '@application/auth';
import { ToolClassifiers } from '@application/engine';
import { AuditController } from '@adapter/inbound/http/audit/audit.controller';
import { AuditEventsController } from '@adapter/inbound/http/audit/audit-events.controller';
import { DeviceHistoryController } from '@adapter/inbound/http/devices/device-history.controller';
import { DrizzleAuditEventReader } from '@adapter/outbound/persistence/audit/drizzle-audit-event.reader';
import { DrizzleAuditTrailReader } from '@adapter/outbound/persistence/audit/drizzle-audit-trail.reader';
import { AuthModule } from './auth.module';
import { engineToolClassifierProviders } from './engines';

/**
 * The read side of `audit`: the query of the trail and of the account facts, and nothing else.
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
  imports: [AuthModule],
  controllers: [AuditController, AuditEventsController, DeviceHistoryController],
  providers: [
    { provide: AUDIT_TRAIL_READER, useClass: DrizzleAuditTrailReader },
    { provide: AUDIT_EVENT_READER, useClass: DrizzleAuditEventReader },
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
})
export class AuditQueryModule {}
