import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { SESSION_CLOSED_FACT, SESSION_TURN_COMPLETED_FACT } from '@application/shared';
import type { SessionFact } from '@application/shared';
import { WorkflowRunExecutor } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { WORKFLOW_RUN_ADMITTED } from './workflow-observers';

type TurnFact = Extract<SessionFact, { name: typeof SESSION_TURN_COMPLETED_FACT }>;
type ClosedFact = Extract<SessionFact, { name: typeof SESSION_CLOSED_FACT }>;

/**
 * What the executor hears on the bus (plan 32, B-19…B-21): a run admitted, and the facts of the
 * sessions a run opened — the cost of a turn, the turn a step waits for, the close of its session. A
 * fact of a session no run opened is not the engine's. A failure here is logged and stays here.
 */
@Injectable()
export class WorkflowRunListeners {
  constructor(
    @Inject(WorkflowRunExecutor) private readonly executor: WorkflowRunExecutor,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(WORKFLOW_RUN_ADMITTED)
  onAdmitted(runId: string): void {
    this.executor.kick(runId);
  }

  @OnEvent(SESSION_TURN_COMPLETED_FACT)
  async onTurn(fact: TurnFact): Promise<void> {
    await this.ofRun(fact, 'turn', async (runId) => {
      if (fact.turn.costUsd !== null) {
        await this.executor.recordCost(runId, fact.session.id, fact.turn.costUsd);
      }
      await this.executor.wake(runId, {
        kind: 'turn',
        reference: fact.session.id,
        data: {
          turnId: fact.turn.turnId,
          outcome: fact.turn.outcome,
          durationMs: fact.turn.durationMs,
          structured: fact.turn.structured,
          lastMessage: fact.lastMessage,
        },
      });
    });
  }

  @OnEvent(SESSION_CLOSED_FACT)
  async onClosed(fact: ClosedFact): Promise<void> {
    await this.ofRun(fact, 'close', async (runId) => {
      await this.executor.wake(runId, {
        kind: 'close',
        reference: fact.session.id,
        data: { reason: fact.reason },
      });
    });
  }

  /** [work] for the run of the fact's session — nothing for a session no run opened. */
  private async ofRun(
    fact: TurnFact | ClosedFact,
    name: string,
    work: (runId: string) => Promise<void>,
  ): Promise<void> {
    const runId = fact.session.workflowRunId;
    if (runId !== null) {
      await this.guarded(runId, name, () => work(runId));
    }
  }

  private async guarded(runId: string, fact: string, work: () => Promise<void>): Promise<void> {
    this.logger.debug(
      { op: 'workflow.fact', layer: 'adapter', runId, fact },
      'a fact of a session of a run arrived',
    );
    try {
      await work();
    } catch (error) {
      this.logger.warn(
        { op: 'workflow.fact', layer: 'adapter', runId, fact, err: error },
        'a fact of a run could not be applied',
      );
    }
  }
}
