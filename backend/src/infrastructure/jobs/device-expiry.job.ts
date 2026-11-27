import { Inject, Injectable } from '@nestjs/common';

import { ExpirePendingDevicesUseCase, RevokeInactiveDevicesUseCase } from '@application/auth';
import { SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { SweepJob } from './sweep-job';

/**
 * How often the forgotten registrations are swept.
 *
 * An hour, against a deadline of seven days: the cadence is not a security boundary, because
 * approving a registration past the deadline is refused by the use case whether or not the sweep
 * has run. What the job buys is that the row actually goes, so the list stays short.
 */
export const DEVICE_SWEEP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * The periodic sweep of the devices: pending registrations nobody approved, and — only when an
 * operator switched it on — approved devices nobody has opened for too long (plan 17, D-09), in the
 * same pass and under the same cadence.
 *
 * The first sweep waits the whole interval: nothing is lost by a registration outliving its
 * deadline by an hour, because approving it is refused either way.
 */
@Injectable()
export class DeviceExpiryJob extends SweepJob {
  constructor(
    @Inject(ExpirePendingDevicesUseCase) private readonly expire: ExpirePendingDevicesUseCase,
    @Inject(RevokeInactiveDevicesUseCase) private readonly inactive: RevokeInactiveDevicesUseCase,
    @Inject(SCHEDULER) scheduler: Scheduler,
    @Inject(LOGGER) logger: Logger,
    intervalMs: number = DEVICE_SWEEP_INTERVAL_MS,
  ) {
    super(scheduler, logger, intervalMs, {
      op: 'device.expire',
      module: 'auth',
      removed: 'swept devices: pending registrations past the deadline, inactive ones revoked',
      failed: 'the sweep of devices failed',
    });
  }

  /** Both halves, in order: the forgotten registrations first, then the inactive devices. */
  protected async removeDue(): Promise<number> {
    const expired = await this.expire.execute();
    const revoked = await this.inactive.execute();

    return expired + revoked;
  }
}
