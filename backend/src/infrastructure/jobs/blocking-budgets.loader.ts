import { Inject, Injectable } from '@nestjs/common';
import type { OnApplicationBootstrap } from '@nestjs/common';

import { AdmitTurnUseCase } from '@application/usage';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * Loads, at boot, who has a blocking budget (plan 16, S-104) — what lets the admission refuse such a
 * person when the usage database cannot answer later. A load that fails is an `error`: until a budget
 * is created or changed, those users are admitted on failure instead of refused.
 */
@Injectable()
export class BlockingBudgetsLoader implements OnApplicationBootstrap {
  constructor(
    @Inject(AdmitTurnUseCase) private readonly admission: AdmitTurnUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.admission.load();
    } catch (error) {
      this.logger.error(
        { op: 'usage.blockingBudgets.load', layer: 'infrastructure', err: error },
        'who has a blocking budget could not be read; a failing database will admit them until a budget changes',
      );
    }
  }
}
