import type { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';

import type { CancelScheduled, Scheduler } from '@application/shared';

/** When a job runs: first, and then every how long. */
export interface JobCadence {
  readonly firstDelayMs: number;
  readonly intervalMs: number;
}

/**
 * A job that runs on a cadence for as long as the application is up.
 *
 * It re-arms itself through the `Scheduler` port rather than using `setInterval`, for the same
 * reason every other deadline in this backend goes through it: one place arms timers, and that
 * place `unref`s them, so a pending run never holds the process open on its way out.
 *
 * The next run is armed when the previous one has **finished**, never on a fixed beat: a slow run
 * cannot pile a second one on top of itself. And it is armed whatever the run did — {@link run} is
 * expected to log its own failure and resolve, because a job that stopped for good after one bad
 * pass would be a job nobody notices has stopped.
 */
/**
 * How often a job switched off by its configuration looks again, when that configuration may change
 * in execution (ADR-033): the same ceiling the reapers' own cadence has.
 */
export const JOB_RECHECK_MS = 60_000;

export abstract class PeriodicJob implements OnApplicationBootstrap, OnModuleDestroy {
  private cancel: CancelScheduled | null = null;
  private stopped = false;

  /**
   * Whether the cadence follows a setting the screen changes in execution (ADR-033): then a job
   * switched off keeps looking, every {@link JOB_RECHECK_MS}, and starts when it is switched on.
   */
  protected readonly followsConfiguration: boolean = false;

  protected constructor(private readonly scheduler: Scheduler) {}

  /** The cadence, or `null` when this job is switched off. Read again every time the job is armed. */
  protected abstract cadence(): JobCadence | null;

  /** One pass. Logs its own failure; never rejects. */
  protected abstract run(): Promise<void>;

  onApplicationBootstrap(): void {
    const cadence = this.cadence();

    if (cadence !== null) {
      this.arm(cadence.firstDelayMs);
    } else if (this.followsConfiguration) {
      this.arm(JOB_RECHECK_MS);
    }
  }

  onModuleDestroy(): void {
    this.stopped = true;
    this.cancel?.();
    this.cancel = null;
  }

  private arm(delayMs: number): void {
    if (this.stopped) {
      return;
    }

    this.cancel = this.scheduler.after(delayMs, () => {
      if (this.cadence() === null) {
        this.rearm();
        return;
      }
      void this.run().then(() => {
        this.rearm();
      });
    });
  }

  /** The next pass at the cadence of now — or, switched off, a look again or nothing. */
  private rearm(): void {
    const cadence = this.cadence();
    if (cadence !== null) {
      this.arm(cadence.intervalMs);
    } else if (this.followsConfiguration) {
      this.arm(JOB_RECHECK_MS);
    }
  }
}
