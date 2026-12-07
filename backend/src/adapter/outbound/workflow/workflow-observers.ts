import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import type { AdmissionObserver, WorkflowNotices } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** The name on the bus of a watched folder that went away (plan 32, B-48). */
export const WORKFLOW_WATCH_LOST = 'workflow.watchLost';

/**
 * Every run the admission refused, logged and counted by reason (plan 32, B-18) — never silent; the
 * diagnostics of plan 18 read the counts. The log says the workflow, the event and the reason.
 */
@Injectable()
export class LoggingAdmissionObserver implements AdmissionObserver {
  private readonly counts = new Map<string, number>();

  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  discarded(workflowId: string, eventId: string, reason: string): void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    this.logger.debug(
      { op: 'workflow.admission', layer: 'adapter', workflowId, eventId, reason },
      'a trigger was not admitted',
    );
  }

  /** How many triggers were refused, by reason, since the backend started. */
  discards(): Readonly<Record<string, number>> {
    return Object.fromEntries(this.counts);
  }
}

/**
 * What the owner of a workflow is told outside a run: a watched folder that went away is logged at
 * `warn` and put on the bus, where the notices hear of it (plan 32, B-48, S-247).
 */
@Injectable()
export class BusWorkflowNotices implements WorkflowNotices {
  constructor(
    @Inject(EventEmitter2) private readonly emitter: EventEmitter2,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  watchLost(userId: string, workflowId: string, folder: string): void {
    this.logger.warn(
      { op: 'workflow.watchLost', layer: 'adapter', workflowId, folder },
      'the folder of a files.changed workflow went away',
    );
    try {
      this.emitter.emit(WORKFLOW_WATCH_LOST, { userId, workflowId, folder });
    } catch (error) {
      this.logger.error(
        { op: 'workflow.watchLost', layer: 'adapter', workflowId, err: error },
        `a consumer of ${WORKFLOW_WATCH_LOST} failed`,
      );
    }
  }
}
