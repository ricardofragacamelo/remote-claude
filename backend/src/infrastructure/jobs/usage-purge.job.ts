import { Inject, Injectable } from '@nestjs/common';

import { PurgeUsageUseCase } from '@application/usage';
import { SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { APP_CONFIG } from '../config/environment';
import type { AppConfig } from '../config/environment';
import { PeriodicJob } from './periodic-job';
import type { JobCadence } from './periodic-job';

/** How soon after boot the first purge runs, and how often after it — once an hour is plenty for a window of days. */
export const USAGE_PURGE_FIRST_RUN_DELAY_MS = 120_000;
export const USAGE_PURGE_INTERVAL_MS = 3_600_000;

const CONTEXT = { op: 'usage.purge', layer: 'infrastructure', module: 'usage' } as const;

/**
 * Keeps the usage of each turn only for `RC_USAGE_RETENTION_DAYS` (plan 16, B-12, D-07): removes the
 * older turns in batches that never hold the writes back, and logs how many went.
 */
@Injectable()
export class UsagePurgeJob extends PeriodicJob {
  constructor(
    @Inject(PurgeUsageUseCase) private readonly purge: PurgeUsageUseCase,
    @Inject(SCHEDULER) scheduler: Scheduler,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    super(scheduler);
  }

  /** One purge now — what the schedule runs, and what a test calls. It logs a failure, never throws. */
  async purgeNow(): Promise<number> {
    try {
      const removed = await this.purge.execute(this.config.usage.retentionDays);
      this.logger.info(
        { ...CONTEXT, removed, retentionDays: this.config.usage.retentionDays },
        removed === 0 ? 'no usage past its retention' : 'usage past its retention was purged',
      );
      return removed;
    } catch (error) {
      this.logger.error({ ...CONTEXT, err: error }, 'the usage purge failed');
      return 0;
    }
  }

  protected cadence(): JobCadence {
    return { firstDelayMs: USAGE_PURGE_FIRST_RUN_DELAY_MS, intervalMs: USAGE_PURGE_INTERVAL_MS };
  }

  protected async run(): Promise<void> {
    await this.purgeNow();
  }
}
