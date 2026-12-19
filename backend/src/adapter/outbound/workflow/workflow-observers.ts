import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import type {
  AdmissionObserver,
  GraphObserver,
  DefinitionChange,
  WorkflowChanges,
  WorkflowNotices,
  RunGraphObserver,
  RunImportNotices,
  ScheduleMiss,
  ScheduleNotices,
  ScheduleView,
  StoredRunHead,
} from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The layout of a workflow's graph, logged (plan 36, B-06): its size and its time at `debug`, a grid
 * past the deadline or a failed library at `warn` — never the text (S-24). A run drawn on its flow, at
 * `debug`, by its ids and sizes (B-22).
 */
@Injectable()
export class LoggingGraphObserver implements GraphObserver, RunGraphObserver {
  constructor(@Inject(LOGGER) private readonly logger: Logger) {}

  laidOut(
    nodes: number,
    edges: number,
    elapsedMs: number,
    degraded: boolean,
    drawing: Parameters<GraphObserver['laidOut']>[4],
  ): void {
    // The direction and how many notes — never what a note says (plan 40, S-17).
    this.logger.debug(
      {
        op: 'workflow.graph',
        layer: 'adapter',
        nodes,
        edges,
        elapsedMs,
        degraded,
        direction: drawing.direction,
        notes: drawing.notes,
      },
      'workflow graph laid out',
    );
  }

  degraded(nodes: number, elapsedMs: number, reason: 'late' | 'failed'): void {
    this.logger.warn(
      { op: 'workflow.graph', layer: 'adapter', nodes, elapsedMs, reason, outcome: 'degraded' },
      'workflow graph laid out as a grid',
    );
  }

  overlaid(drawn: Parameters<RunGraphObserver['overlaid']>[0]): void {
    this.logger.debug(
      { op: 'workflow.runGraph', layer: 'adapter', ...drawn },
      'workflow run drawn on its flow',
    );
  }
}

/** A run created in `queued`, on the bus — the executor takes it (plan 32, B-19). */
export const WORKFLOW_RUN_ADMITTED = 'workflow.runAdmitted';

/** How many refusals the diagnostic lists, the newest. */
export const RECENT_DISCARDS = 20;

/** One refusal of the admission, as the diagnostic lists it. */
export interface RecentDiscard {
  readonly workflowId: string;
  readonly reason: string;
  readonly at: string;
}

/** The name on the bus of a watched folder that went away (plan 32, B-48). */
export const WORKFLOW_WATCH_LOST = 'workflow.watchLost';

/** The name on the bus of a time of a `schedule` that did not fire (plan 37, B-13). */
export const WORKFLOW_SCHEDULE_MISSED = 'workflow.scheduleMissed';

/** What `workflow.scheduleMissed` carries on the bus: whose, which workflow, and the miss. */
export interface WorkflowScheduleMissedEvent {
  readonly userId: string;
  readonly workflowId: string;
  readonly workflow: string;
  readonly miss: ScheduleMiss;
}

/**
 * Every run the admission refused, logged and counted by reason (plan 32, B-18) — never silent; the
 * diagnostics of plan 18 read the counts and the newest ones. The log says the workflow, the event
 * and the reason. A run admitted goes on the bus, for the executor.
 */
@Injectable()
export class LoggingAdmissionObserver implements AdmissionObserver {
  private readonly counts = new Map<string, number>();
  private readonly recent: RecentDiscard[] = [];

  constructor(
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(EventEmitter2) private readonly emitter: EventEmitter2,
  ) {}

  admitted(workflowId: string, runId: string): void {
    this.logger.debug(
      { op: 'workflow.admission', layer: 'adapter', workflowId, runId, outcome: 'created' },
      'a trigger became a run',
    );
    this.emitter.emit(WORKFLOW_RUN_ADMITTED, runId);
  }

  /** The newest refusals, newest first. */
  recentDiscards(): readonly RecentDiscard[] {
    return [...this.recent].reverse();
  }

  discarded(workflowId: string, eventId: string, reason: string): void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    this.recent.push({ workflowId, reason, at: new Date().toISOString() });
    if (this.recent.length > RECENT_DISCARDS) {
      this.recent.shift();
    }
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

/** A workflow of a user changed, on the bus (plan 32, B-30). */
export const WORKFLOW_DEFINITION_CHANGED = 'workflow.definitionChanged';

/** What `workflow.definitionChanged` carries on the bus. */
export interface WorkflowDefinitionChangedEvent {
  readonly userId: string;
  readonly workflowId: string | null;
  readonly change: DefinitionChange;
  readonly version: number | null;
  /** The schedule after a `rescheduled` (plan 37, B-14) — absent for every other change. */
  readonly schedule?: ScheduleView;
}

/** What a change of a workflow is said with — the port's own arguments. */
type ChangedArguments = Parameters<WorkflowChanges['changed']>;

/** A run of a user was imported, on the bus (plan 33, B-15). */
export const WORKFLOW_RUN_IMPORTED = 'workflow.runImported';

/** What `workflow.runImported` carries on the bus: the owner, and the head of the run. */
export interface WorkflowRunImportedEvent {
  readonly userId: string;
  readonly run: StoredRunHead;
}

/**
 * What the owner of a workflow is told outside a run: a watched folder that went away is logged at
 * `warn` and put on the bus, where the notices hear of it (plan 32, B-48, S-247).
 */
@Injectable()
export class BusWorkflowNotices
  implements WorkflowNotices, WorkflowChanges, RunImportNotices, ScheduleNotices
{
  constructor(
    @Inject(EventEmitter2) private readonly emitter: EventEmitter2,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** A workflow of [userId] changed (B-30) — for the screens watching every run of theirs. */
  /** A run of [userId] came in a package (B-15) — for the screens watching every run of theirs. */
  imported(userId: string, run: StoredRunHead): void {
    const event: WorkflowRunImportedEvent = { userId, run };
    this.logger.debug(
      { op: 'workflow.import', layer: 'adapter', runId: run.id, status: run.status },
      'a run was imported',
    );
    this.emitter.emit(WORKFLOW_RUN_IMPORTED, event);
  }

  changed(...[userId, workflowId, change, version, schedule]: ChangedArguments): void {
    const event: WorkflowDefinitionChangedEvent = {
      userId,
      workflowId,
      change,
      version,
      ...(schedule === undefined ? {} : { schedule }),
    };
    this.logger.debug(
      { op: 'workflow.definition', layer: 'adapter', workflowId, change, version },
      'a workflow changed',
    );
    this.emitter.emit(WORKFLOW_DEFINITION_CHANGED, event);
  }

  /** A time of a schedule did not fire (B-13): logged, and on the bus for the centre (S-85). */
  scheduleMissed(userId: string, workflowId: string, workflow: string, miss: ScheduleMiss): void {
    const at = miss.at.toISOString();
    this.logger.info(
      { op: 'workflow.scheduleMissed', layer: 'adapter', workflowId, at, reason: miss.reason },
      'a time of a schedule did not fire',
    );
    const event: WorkflowScheduleMissedEvent = { userId, workflowId, workflow, miss };
    try {
      this.emitter.emit(WORKFLOW_SCHEDULE_MISSED, event);
    } catch (error) {
      this.logger.error(
        { op: 'workflow.scheduleMissed', layer: 'adapter', workflowId, err: error },
        `a consumer of ${WORKFLOW_SCHEDULE_MISSED} failed`,
      );
    }
  }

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
