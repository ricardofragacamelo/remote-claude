import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import {
  SESSION_CLOSED_FACT,
  SESSION_TURN_COMPLETED_FACT,
  TOOL_COMPLETED_FACT,
} from '@application/shared';
import type { SessionFact } from '@application/shared';
import {
  ProfileAnswers,
  RunParking,
  WorkflowRunExecutor,
  WorkflowRunRemediations,
} from '@application/workflow';
import type { PermissionRequestedEvent, PermissionResolvedEvent } from '@application/permission';
import { SessionRegistry } from '@application/session';
import { LOGGER, type Logger } from '@shared/logging/logger';
import type { DecisionView } from '@application/decision';
import { WORKFLOW_DECISION_SOURCE } from '@application/workflow';
import { DECISION_ANSWERED, DECISION_SUPERSEDED } from '../decision/emitter-decision.events';
import { PERMISSION_REQUESTED, PERMISSION_RESOLVED } from '../permission/emitter-permission.events';
import { pendingOf } from './pending-interactions';
import { WORKFLOW_RUN_FINISHED } from './run-engine.adapters';
import type { WorkflowRunFinishedEvent } from './run-engine.adapters';
import { WORKFLOW_RUN_ADMITTED } from './workflow-observers';

type TurnFact = Extract<SessionFact, { name: typeof SESSION_TURN_COMPLETED_FACT }>;
type ClosedFact = Extract<SessionFact, { name: typeof SESSION_CLOSED_FACT }>;
type ToolFact = Extract<SessionFact, { name: typeof TOOL_COMPLETED_FACT }>;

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
    // Plan 34, B-18: what answers the decision of an escalated error.
    @Inject(WorkflowRunRemediations)
    private readonly remediations: WorkflowRunRemediations | null = null,
    // Plan 34, B-24: the questions a run's session holds before it parks, and the sessions' owners.
    @Inject(RunParking) private readonly parking: RunParking | null = null,
    @Inject(SessionRegistry) private readonly registry: SessionRegistry | null = null,
    // Plan 35, B-17: the architect and the reviewer a profile runs beside a batch.
    @Inject(ProfileAnswers) private readonly profiles: ProfileAnswers | null = null,
  ) {}

  /**
   * A session of a run asked a person (plan 34, B-24): a question, a plan or a tool outside the
   * rules — held for its `holdFor`, then parked. A request a rule answered never gets here.
   */
  @OnEvent(PERMISSION_REQUESTED)
  async onRequested(event: PermissionRequestedEvent): Promise<void> {
    const request = event.request;
    const starter = this.registry?.find(request.sessionId)?.session.startedBy;
    const interaction = starter?.kind === 'workflow' ? pendingOf(request) : null;
    if (starter?.kind !== 'workflow' || interaction === null) {
      return;
    }
    await this.guarded(starter.runId, 'held', () =>
      (this.parking as RunParking).asked(starter.runId, request.sessionId.value, interaction),
    );
  }

  /** The request was answered — by a person, a rule, or its session's end: nothing to park. */
  @OnEvent(PERMISSION_RESOLVED)
  onResolved(event: PermissionResolvedEvent): void {
    this.parking?.settled(event.request.id);
  }

  /** The kinds of the tools refused in the turn in course of each session of a run (plan 34, S-74). */
  private readonly denied = new Map<string, string[]>();

  /** A tool of a session of a run was refused: kept until its turn ends, for the step to read. */
  @OnEvent(TOOL_COMPLETED_FACT)
  onTool(fact: ToolFact): void {
    if (fact.session.workflowRunId === null || fact.tool.status !== 'denied') {
      return;
    }
    const kinds = this.denied.get(fact.session.id) ?? [];
    this.denied.set(fact.session.id, [...kinds, fact.tool.kind ?? 'unknown']);
  }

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
      const turn = {
        kind: 'turn' as const,
        reference: fact.session.id,
        data: {
          turnId: fact.turn.turnId,
          outcome: fact.turn.outcome,
          durationMs: fact.turn.durationMs,
          structured: fact.turn.structured,
          outputInvalid: fact.turn.outputInvalid,
          costUsd: fact.turn.costUsd,
          lastMessage: fact.lastMessage,
          denied: this.taken(fact.session.id),
        },
      };
      // The turn of an architect or a reviewer of the profile: its answer, not a step's (plan 35).
      if (this.profiles?.isAnswering(fact.session.id) === true) {
        await this.profiles.turnEnded(fact.session.id, turn);
        return;
      }
      await this.executor.wake(runId, turn);
    });
  }

  @OnEvent(SESSION_CLOSED_FACT)
  async onClosed(fact: ClosedFact): Promise<void> {
    this.denied.delete(fact.session.id);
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
    if (decision.sourceRef?.['escalation'] === true) {
      await this.guarded(runId, 'escalation', () => this.remedied(runId, decision));
      return;
    }
    await this.guarded(runId, 'decision', async () => {
      const data = {
        status: decision.status,
        answers: decision.answer,
        by: decision.answeredBy,
        from: decision.answeredFrom,
      };
      const woke = await this.executor.wake(runId, {
        kind: 'decision',
        reference: decision.id,
        data,
      });
      // The answer to a batch parked while another runs: kept for when that one ends (B-25).
      if (!woke && decision.status === 'answered') {
        await this.executor.answerParked(runId, decision.id, data);
      }
    });
  }

  /**
   * The answer of the decision of an escalated error (plan 34, B-18, S-102): the remediation chosen,
   * with the text written, applied as the panel applies it — one withdrawn needs nothing.
   */
  private async remedied(runId: string, decision: DecisionView): Promise<void> {
    const [answer] = decision.answer;
    const action = answer?.selected[0];
    if (decision.status !== 'answered' || answer === undefined || action === undefined) {
      return;
    }
    await this.remediations?.apply({
      runId,
      userId: decision.userId,
      error: Number(decision.sourceRef?.['seq']),
      action,
      text: answer.text,
      from: decision.answeredFrom ?? 'web',
    });
  }

  /** The tools refused in the turn of [sessionId] that ended — and no longer kept. */
  private taken(sessionId: string): readonly string[] {
    const kinds = this.denied.get(sessionId) ?? [];
    this.denied.delete(sessionId);
    return kinds;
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
