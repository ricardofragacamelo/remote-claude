import type { Logger } from '@shared/logging/logger';
import type { Scheduler } from '@application/shared';
import type { ScheduleFiring } from '@application/workflow';
import { PeriodicJob, type JobCadence } from './periodic-job';

const CONTEXT = { op: 'workflow.schedule', layer: 'infrastructure', module: 'workflow' } as const;

/**
 * The job of the schedules (plan 37, B-13): every `RC_WORKFLOW_SCHEDULE_TICK_MS`, the times that came
 * due fire through the trigger path, and the ones that cannot are skipped and recorded. The cadence
 * is read at each re-arm from the very object the settings screen changes (`runtime`, D-27). A pass
 * that fails is logged, and the next one runs as usual (S-90).
 */
export class WorkflowScheduleJob extends PeriodicJob {
  constructor(
    private readonly firing: ScheduleFiring,
    scheduler: Scheduler,
    private readonly logger: Logger,
    /** The workflows' configuration in force — its `scheduleTickMs` changes on the settings screen. */
    private readonly settings: { readonly scheduleTickMs: number },
  ) {
    super(scheduler);
  }

  /** One pass now — what the cadence runs, and what a test calls. Logs its failure, never throws. */
  async passNow(): Promise<void> {
    try {
      const report = await this.firing.pass();
      const moved = report.fired + report.missed + report.passed + report.raced + report.ended;
      if (moved > 0) {
        this.logger.info({ ...CONTEXT, ...report }, 'the schedules that came due were handled');
      } else {
        this.logger.debug(CONTEXT, 'no schedule came due');
      }
    } catch (error) {
      this.logger.error({ ...CONTEXT, err: error }, 'the pass over the schedules failed');
    }
  }

  protected cadence(): JobCadence {
    const intervalMs = this.settings.scheduleTickMs;
    return { firstDelayMs: intervalMs, intervalMs };
  }

  protected run(): Promise<void> {
    return this.passNow();
  }
}
