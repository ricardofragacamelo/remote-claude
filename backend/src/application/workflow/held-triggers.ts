import type { Clock } from '@domain/shared';
import type { AdmissionOutcome, ManualRun, WorkflowAdmission } from './admission';
import type { HeldTrigger, WorkflowRepository } from './ports/workflow.repository';
import type { TriggerIndex } from './trigger-index';

/**
 * The queue of the global switch (plan 32, D-18): lifting the switch runs what waited, in the order
 * it arrived, each trigger passing the admission **again** with the version active now (S-256) —
 * `concurrency` and the rate still hold, and what they refuse is dropped, never held again. What
 * expired, or whose workflow was turned off, goes (S-255, S-259). A trigger is taken by one drain only
 * (S-257).
 */
export class HeldTriggers {
  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly index: TriggerIndex,
    private readonly admission: WorkflowAdmission,
    private readonly clock: Clock,
  ) {}

  async drain(userId: string): Promise<readonly AdmissionOutcome[]> {
    await this.workflows.dropExpiredHeld(this.clock.now());
    const outcomes: AdmissionOutcome[] = [];
    for (const held of await this.workflows.heldOf(userId)) {
      const outcome = await this.release(held);
      if (outcome !== null) {
        outcomes.push(outcome);
      }
    }
    return outcomes;
  }

  /** Lets the expired triggers go — the sweep (S-255). */
  sweep(): Promise<number> {
    return this.workflows.dropExpiredHeld(this.clock.now());
  }

  private async release(held: HeldTrigger): Promise<AdmissionOutcome | null> {
    if (!(await this.workflows.releaseHeld(held.id))) {
      return null;
    }
    const entry = this.index.entry(held.workflowId);
    if (entry === null) {
      return null;
    }
    const fact = held.fact;
    const workflowId = fact['workflowId'];
    return this.admission.admit(
      entry,
      {
        on: String(fact['on']),
        eventId: held.eventId,
        userId: held.userId,
        depth: Number(fact['depth']),
        data: (fact['data'] ?? {}) as Readonly<Record<string, unknown>>,
        ...(typeof workflowId === 'string' ? { workflowId } : {}),
      },
      held.manual === null ? null : (held.manual as unknown as ManualRun),
      true,
    );
  }
}
