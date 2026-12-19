import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { NotifyWorkflowRunUseCase } from '@application/notification';
import type { RunAudience } from '@application/notification';
import { WorkflowRunWatchers } from '@application/workflow';
import type { RunNotice } from '@application/workflow';
import { UserId } from '@domain/auth';
import { WORKFLOW_RUN_NOTICE } from '@adapter/outbound/workflow/run-engine.adapters';
import {
  WORKFLOW_SCHEDULE_MISSED,
  WORKFLOW_WATCH_LOST,
} from '@adapter/outbound/workflow/workflow-observers';
import type { WorkflowScheduleMissedEvent } from '@adapter/outbound/workflow/workflow-observers';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** Whether a screen of the user watches a run — the workflow module's registry of watchers. */
@Injectable()
export class WatchersRunAudience implements RunAudience {
  constructor(@Inject(WorkflowRunWatchers) private readonly watchers: WorkflowRunWatchers) {}

  isWatchingRun(userId: string, runId: string): boolean {
    return this.watchers.isWatching(userId, runId);
  }
}

/**
 * The consumer of the notices the runs of the workflows ask for (plan 32, B-24): kept in the centre
 * and pushed, unless somebody is watching the run. It does not wait: the producer is a transition
 * of a run, and a provider must never be in its path.
 */
@Injectable()
export class NotifyOnWorkflowRun {
  constructor(
    @Inject(NotifyWorkflowRunUseCase) private readonly notify: NotifyWorkflowRunUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** A watched folder went away (B-48, S-247): the owner finds it in the centre. */
  @OnEvent(WORKFLOW_WATCH_LOST)
  lost(event: {
    readonly userId: string;
    readonly workflowId: string;
    readonly folder: string;
  }): void {
    const line = {
      op: 'notification.record',
      layer: 'adapter',
      module: 'notification',
      kind: 'workflowWatchLost',
      workflowId: event.workflowId,
    };
    void this.notify
      .watchLost(UserId.create(event.userId), event.workflowId, event.folder, new Date())
      .then(() => {
        this.logger.debug(line, 'the owner was told a watched folder went away');
      })
      .catch((error: unknown) => {
        this.logger.warn({ ...line, err: error }, 'the owner could not be told of a lost folder');
      });
  }

  /** A time of a schedule did not fire (plan 37, B-13, S-85): the owner finds it in the centre. */
  @OnEvent(WORKFLOW_SCHEDULE_MISSED)
  scheduleMissed(event: WorkflowScheduleMissedEvent): void {
    const line = {
      op: 'notification.record',
      layer: 'adapter',
      module: 'notification',
      kind: 'workflowScheduleMissed',
      workflowId: event.workflowId,
      reason: event.miss.reason,
    };
    void this.notify
      .scheduleMissed(UserId.create(event.userId), event.workflowId, {
        workflow: event.workflow,
        ...event.miss,
      })
      .then(() => {
        this.logger.debug(line, 'the owner was told a time of a schedule did not fire');
      })
      .catch((error: unknown) => {
        this.logger.warn({ ...line, err: error }, 'the owner could not be told of a missed time');
      });
  }

  @OnEvent(WORKFLOW_RUN_NOTICE)
  handle(notice: RunNotice): void {
    const line = {
      op: 'push.send',
      layer: 'adapter',
      module: 'notification',
      kind: 'workflowRun',
      notice: notice.kind,
      runId: notice.runId,
    };

    void this.notify
      .execute({
        userId: UserId.create(notice.userId),
        runId: notice.runId,
        kind: notice.kind,
        workflowName: notice.workflowName,
        steps: notice.steps,
        ...(notice.item === undefined ? {} : { item: notice.item }),
      })
      .then((outcome) => {
        this.logger.debug({ ...line, ...outcome }, 'a notice of a run was sent');
      })
      .catch((error: unknown) => {
        this.logger.warn({ ...line, err: error }, 'a notice of a run could not be sent');
      });
  }
}
