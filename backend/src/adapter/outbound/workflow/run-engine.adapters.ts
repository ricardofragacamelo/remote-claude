import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { RecordAuditEventUseCase } from '@application/audit';
import { SessionRegistry } from '@application/session';
import type {
  RunEvents,
  RunNotice,
  RunSessions,
  RunTouched,
  StoredRun,
  WorkflowInstallation,
  WorkflowTrail,
  WorkflowTrailEntry,
} from '@application/workflow';
import { UserId } from '@domain/auth';
import type { RunStatus } from '@domain/workflow';
import { SessionId } from '@domain/session';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** The end of a run on the bus — once per run (plan 32, B-24, S-122). */
export const WORKFLOW_RUN_FINISHED = 'workflow.runFinished';

/** A transition of a run on the bus — what the live channel of F5 hears. */
export const WORKFLOW_RUN_CHANGED = 'workflow.runChanged';

/** What `workflow.runChanged` carries: the run as it is now, and what the transition touched. */
export interface WorkflowRunChangedEvent extends RunTouched {
  readonly run: StoredRun;
}

/** A notice a workflow asked for (`notifyOn`), on the bus — the notification module's to send. */
export const WORKFLOW_RUN_NOTICE = 'workflow.runNotice';

/** What `workflow.runFinished` carries: ids and the state, never what a step said. */
export interface WorkflowRunFinishedEvent {
  readonly runId: string;
  readonly userId: string;
  readonly workflowId: string | null;
  readonly status: RunStatus;
  readonly depth: number;
  readonly parentRunId: string | null;
}

/** The ids, states and sizes of a run — what every line of the engine says (S-119). */
function described(run: StoredRun): Record<string, unknown> {
  return {
    runId: run.id,
    workflowId: run.workflowId,
    version: run.version,
    status: run.status,
    steps: run.steps.length,
    sessions: run.sessions,
    rowVersion: run.rowVersion,
  };
}

/**
 * What the engine says (plan 32, B-24): each transition and each call to a handler in `debug` — ids,
 * states and sizes, never a prompt, an output or the text of the workflow (S-119) —; the end of a run
 * on the bus once (S-122); the notices to the notification module.
 */
@Injectable()
export class BusRunEvents implements RunEvents {
  constructor(
    @Inject(EventEmitter2) private readonly emitter: EventEmitter2,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  transitioned(run: StoredRun, from: RunStatus, reason: string, touched: RunTouched): void {
    this.logger.debug(
      { op: 'workflow.transition', layer: 'application', ...described(run), from, reason },
      'a run moved',
    );
    const event: WorkflowRunChangedEvent = { run, ...touched };
    this.emitter.emit(WORKFLOW_RUN_CHANGED, event);
  }

  acting(run: StoredRun, step: string, action: string): void {
    this.logger.debug(
      { op: 'workflow.action', layer: 'application', ...described(run), step, action },
      'a step is acting',
    );
  }

  acted(run: StoredRun, step: string, outcome: string): void {
    this.logger.debug(
      { op: 'workflow.action', layer: 'application', ...described(run), step, outcome },
      'a step acted',
    );
  }

  finished(run: StoredRun): void {
    const event: WorkflowRunFinishedEvent = {
      runId: run.id,
      userId: run.userId,
      workflowId: run.workflowId,
      status: run.status,
      depth: run.depth,
      parentRunId: run.parentRunId,
    };
    this.emitter.emit(WORKFLOW_RUN_FINISHED, event);
  }

  notice(notice: RunNotice): void {
    this.logger.debug(
      {
        op: 'workflow.notice',
        layer: 'application',
        runId: notice.runId,
        kind: notice.kind,
        steps: notice.steps,
      },
      'a run asked for a notice',
    );
    this.emitter.emit(WORKFLOW_RUN_NOTICE, notice);
  }

  crashed(runId: string, error: unknown): void {
    this.logger.warn(
      { op: 'workflow.executor', layer: 'application', runId, err: error },
      'work on a run failed',
    );
  }
}

/**
 * The sessions of a run, through the session module (plan 32, B-21, B-22): a turn interrupted when a
 * ceiling passes, and whether an engine resumes a conversation.
 */
export class RegistryRunSessions implements RunSessions {
  constructor(
    private readonly registry: SessionRegistry,
    private readonly installation: WorkflowInstallation,
    private readonly logger: Logger,
  ) {}

  async interrupt(sessionId: string): Promise<void> {
    const live = this.liveOf(sessionId);
    this.logger.debug(
      { op: 'workflow.session.interrupt', layer: 'adapter', sessionId, live: live !== null },
      'a session of a run is interrupted',
    );
    await live?.handle.interrupt();
  }

  canResume(engine: string): boolean {
    return this.installation.engines().get(engine)?.resume === true;
  }

  /** The live session of [sessionId] — none for one gone, or for an id no session ever had. */
  private liveOf(sessionId: string) {
    try {
      return this.registry.find(SessionId.create(sessionId));
    } catch (error) {
      this.logger.debug(
        { op: 'workflow.session.interrupt', layer: 'adapter', sessionId, err: error },
        'a session of a run has no valid id',
      );
      return null;
    }
  }
}

/** The facts of the workflows in the account trail, through the `audit` module (S-118). */
@Injectable()
export class AuditWorkflowTrail implements WorkflowTrail {
  constructor(@Inject(RecordAuditEventUseCase) private readonly audit: RecordAuditEventUseCase) {}

  async record(entry: WorkflowTrailEntry): Promise<void> {
    await this.audit.execute({
      userId: UserId.create(entry.userId),
      kind: entry.kind,
      subjectId: entry.subjectId,
      subjectLabel: entry.subjectLabel,
      details: { ...entry.details },
      at: entry.at,
    });
  }
}
