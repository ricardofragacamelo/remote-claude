import { Inject, Injectable } from '@nestjs/common';

import { RecordPushDeliveryUseCase } from '@application/auth';
import type { PushDeliveryOutcome, PushOutcomes } from '@application/notification';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The outcome of a push, back on the device it was for (plan 17, D-05).
 *
 * It asks `auth` by use case, never by table — the direction the module boundary already has
 * (docs/architecture/backend/03-modules.md#fronteiras).
 *
 * **It never throws.** A database that cannot take the outcome right now costs the screen one stale
 * word; letting the error out would cost the next retry, or the question the push announced. So the
 * failure is a `warn`, with the device and the word — never the message, which never came this far.
 */
@Injectable()
export class RepositoryPushOutcomes implements PushOutcomes {
  constructor(
    @Inject(RecordPushDeliveryUseCase) private readonly recordDelivery: RecordPushDeliveryUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async record(outcome: PushDeliveryOutcome): Promise<void> {
    const context = {
      op: 'push.outcome',
      layer: 'adapter',
      module: 'notification',
      deviceId: outcome.deviceId,
      delivery: outcome.delivery,
    };

    try {
      const recorded = await this.recordDelivery.execute({
        userId: outcome.userId,
        deviceId: outcome.deviceId,
        outcome: outcome.delivery,
      });

      this.logger.debug({ ...context, recorded }, 'push outcome recorded on the device');
    } catch (error) {
      this.logger.warn({ ...context, err: error }, 'push outcome could not be recorded');
    }
  }
}
