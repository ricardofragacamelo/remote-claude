import { Module } from '@nestjs/common';

import type pg from 'pg';

import {
  AUDIT_EVENT_REPOSITORY,
  AUDIT_FEED,
  AUDIT_REPOSITORY,
  InMemoryAuditFeed,
  PurgeAuditTrailUseCase,
  RecordAuditEventUseCase,
  RecordToolInvocationUseCase,
  RecordToolOutcomeUseCase,
} from '@application/audit';
import type { AuditEventRepository, AuditFeed, AuditRepository } from '@application/audit';
import { AUDIT_PURGE_STATUS } from '@application/diagnostics';
import { CLOCK, ID_GENERATOR } from '@application/shared';
import type { Clock, IdGenerator } from '@domain/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { DrizzleAuditRepository } from '@adapter/outbound/persistence/audit/drizzle-audit.repository';
import { DrizzleAuditEventRepository } from '@adapter/outbound/persistence/audit/drizzle-audit-event.repository';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { createAuditPurge } from '../database/audit-purge';
import { DATABASE_POOL } from '../database/database.tokens';
import { AUDIT_PURGE_INTERVAL, AuditPurgeJob } from '../jobs/audit-purge.job';

/**
 * The `audit` module: the trail of every tool invocation, and of the account facts of the same
 * weight — registering, approving and revoking a device
 * (docs/architecture/shared/08-authentication.md#logging).
 *
 * It exports the use cases that write, and the feed that says a line was written — never a line. `audit` is **write-only** to every other module —
 * everybody writes, nobody reads from inside the flow — and a module that exported its repository
 * would be inviting the read that the rule exists to prevent
 * (docs/architecture/backend/03-modules.md#audit).
 *
 * The retention purge lives here too, and is exported to nobody: the job that runs it is the only
 * consumer inside the process, and `pnpm db purge` assembles the same thing through
 * {@link createAuditPurge} outside it.
 */
@Module({
  providers: [
    { provide: AUDIT_REPOSITORY, useClass: DrizzleAuditRepository },
    { provide: AUDIT_EVENT_REPOSITORY, useClass: DrizzleAuditEventRepository },
    // That a line was written, and nothing of what it says: the live trail listens (plan 14, D-12).
    { provide: AUDIT_FEED, useFactory: () => new InMemoryAuditFeed() },
    {
      provide: RecordToolInvocationUseCase,
      inject: [AUDIT_REPOSITORY, ID_GENERATOR, AUDIT_FEED],
      useFactory: (entries: AuditRepository, ids: IdGenerator, feed: AuditFeed) =>
        new RecordToolInvocationUseCase(entries, ids, feed),
    },
    {
      provide: RecordToolOutcomeUseCase,
      inject: [AUDIT_REPOSITORY, ID_GENERATOR, AUDIT_FEED],
      useFactory: (entries: AuditRepository, ids: IdGenerator, feed: AuditFeed) =>
        new RecordToolOutcomeUseCase(entries, ids, feed),
    },
    {
      provide: RecordAuditEventUseCase,
      inject: [AUDIT_EVENT_REPOSITORY, ID_GENERATOR, AUDIT_FEED],
      useFactory: (events: AuditEventRepository, ids: IdGenerator, feed: AuditFeed) =>
        new RecordAuditEventUseCase(events, ids, feed),
    },
    {
      provide: PurgeAuditTrailUseCase,
      inject: [DATABASE_POOL, LOGGER, CLOCK, ID_GENERATOR, APP_CONFIG],
      useFactory: (
        pool: pg.Pool,
        logger: Logger,
        clock: Clock,
        ids: IdGenerator,
        config: AppConfig,
      ) =>
        createAuditPurge({
          pool,
          logger,
          clock,
          ids,
          retentionDays: () => config.audit.retentionDays,
        }),
    },
    {
      provide: AUDIT_PURGE_INTERVAL,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => config.audit.purgeIntervalMs,
    },
    AuditPurgeJob,
    // How the job's last run went, for the health of the installation (plan 18, B-25) — the job,
    // read-only through the port; the purge itself stays exported to nobody.
    { provide: AUDIT_PURGE_STATUS, useExisting: AuditPurgeJob },
  ],
  exports: [
    RecordToolInvocationUseCase,
    RecordToolOutcomeUseCase,
    RecordAuditEventUseCase,
    AUDIT_PURGE_STATUS,
    // The notices only — a writer never gets a reader through it, and a listener never gets a line.
    AUDIT_FEED,
  ],
})
export class AuditModule {}
