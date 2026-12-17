import { Inject, Injectable } from '@nestjs/common';

import { ReapTerminalsUseCase } from '@application/terminal';
import { SCHEDULER } from '@application/shared';
import type { Scheduler } from '@application/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { TerminalHub } from '../websocket/terminal-hub';
import { PeriodicJob } from './periodic-job';
import type { JobCadence } from './periodic-job';
import { reaperIntervalFor } from './session-reaper.job';

/** The periodic pass that ends detached-past-grace and idle-past-TTL terminals — plan 12, B-11. */
@Injectable()
export class TerminalReaperJob extends PeriodicJob {
  constructor(
    @Inject(ReapTerminalsUseCase) private readonly reap: ReapTerminalsUseCase,
    @Inject(TerminalHub) private readonly hub: TerminalHub,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(SCHEDULER) scheduler: Scheduler,
    /** The terminal's configuration in force — both deadlines change on the settings screen. */
    private readonly terminal: { readonly detachGraceMs: number; readonly idleTtlMs: number },
  ) {
    super(scheduler);
  }

  protected override readonly followsConfiguration = true;

  /** One pass, exposed so a test can run it at the instant it chooses. */
  sweep(): { viewerGone: number; idleTimeout: number; removed: number } {
    try {
      const { viewerGone, idleTimeout, removed } = this.reap.execute();

      for (const terminalId of removed) {
        this.hub.forget(terminalId.value);
      }

      if (viewerGone.length > 0 || idleTimeout.length > 0) {
        this.logger.info(
          {
            op: 'terminal.reap',
            layer: 'infrastructure',
            module: 'terminal',
            viewerGone: viewerGone.length,
            idleTimeout: idleTimeout.length,
          },
          'ended terminals past the detach grace or the idle TTL',
        );
      }

      return {
        viewerGone: viewerGone.length,
        idleTimeout: idleTimeout.length,
        removed: removed.length,
      };
    } catch (error) {
      this.logger.error(
        { op: 'terminal.reap', layer: 'infrastructure', module: 'terminal', err: error },
        'the terminal lifecycle sweep failed',
      );
      return { viewerGone: 0, idleTimeout: 0, removed: 0 };
    }
  }

  protected cadence(): JobCadence | null {
    const intervalMs = reaperIntervalFor(
      Math.min(this.terminal.detachGraceMs, this.terminal.idleTtlMs),
    );
    return { firstDelayMs: intervalMs, intervalMs };
  }

  protected run(): Promise<void> {
    this.sweep();
    return Promise.resolve();
  }
}
