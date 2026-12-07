import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { SESSION_CLOSED_FACT, SESSION_TURN_COMPLETED_FACT } from '@application/shared';
import type { SessionFact } from '@application/shared';
import { WorkflowRunExecutor } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';
import type { DecisionView } from '@application/decision';
import { WORKFLOW_DECISION_SOURCE } from '@application/workflow';
import { DECISION_ANSWERED, DECISION_SUPERSEDED } from '../decision/emitter-decision.events';
import { WORKFLOW_RUN_FINISHED } from './run-engine.adapters';
import type { WorkflowRunFinishedEvent } from './run-engine.adapters';
import { WORKFLOW_RUN_ADMITTED } from './workflow-observers';

type TurnFact = Extract<SessionFact, { name: typeof SESSION_TURN_COMPLETED_FACT }>;
type ClosedFact = Extract<SessionFact, { name: typeof SESSION_CLOSED_FACT }>;

/**
 * What the executor hears on the bus (plan 32, B-19…B-21, B-26, B-28): a run admitted; the facts of
 * the sessions a run opened — the cost of a turn, the turn a step waits for, the close of its session
 * —; a slot given back; the answer of a decision a run opened; the end of a child run. A fact of a
 * session no run opened is not the engine's. A failure here is logged and stays here.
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
          outputInvalid: fact.turn.outputInvalid,
          costUsd: fact.turn.costUsd,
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
    // Any session that closed gave a slot back: the runs waiting for one try again (S-132).
    await this.guarded('*', 'capacity', () => this.executor.capacityFreed());
  }

  /** A decision a run opened was answered — or its deadline closed it (S-141, S-142). */
  @OnEvent(DECISION_ANSWERED)
  async onDecisionAnswered(decision: DecisionView): Promise<void> {
    await this.ofDecision(decision);
  }

  @OnEvent(DECISION_SUPERSEDED)
  async onDecisionSuperseded(decision: DecisionView): Promise<void> {
    await this.ofDecision(decision);
  }

  /** A child run ended: the `workflow.run` step of its parent goes on (S-144). */
  @OnEvent(WORKFLOW_RUN_FINISHED)
  async onRunFinished(event: WorkflowRunFinishedEvent): Promise<void> {
    const parent = event.parentRunId;
    if (parent === null) {
      return;
    }
    await this.guarded(parent, 'run', async () => {
      await this.executor.wake(parent, {
        kind: 'run',
        reference: event.runId,
        data: { status: event.status },
      });
    });
  }

  private async ofDecision(decision: DecisionView): Promise<void> {
    const runId = decision.sourceRef?.['runId'];
    if (decision.source !== WORKFLOW_DECISION_SOURCE || typeof runId !== 'string') {
      return;
    }
    await this.guarded(runId, 'decision', async () => {
      await this.executor.wake(runId, {
        kind: 'decision',
        reference: decision.id,
        data: {
          status: decision.status,
          answers: decision.answer,
          by: decision.answeredBy,
          from: decision.answeredFrom,
        },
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
