import type { Clock } from '@domain/shared';
import { foundDecision } from './decision-lookup';
import type { DecisionEvents } from './ports/decision-events.port';
import type { DecisionRepository } from './ports/decision.repository';
import { viewOf } from './decision-view';
import type { DecisionView } from './decision-view';

/**
 * Withdraws (`superseded` — an execution stopped) or drops (`cancelled` — an item skipped) a decision,
 * by whoever opened it (B-06). On one already closed nothing happens and nothing is said (S-30): the
 * end it has is the end it keeps.
 */
export class CloseDecisionUseCase {
  constructor(
    private readonly events: DecisionEvents,
    private readonly decisions: DecisionRepository,
    private readonly clock: Clock,
  ) {}

  /** @throws {import('@domain/decision').DecisionNotFoundError} no such decision */
  supersede(decisionId: string, reason: string | null): Promise<DecisionView> {
    return this.close(decisionId, 'superseded', reason);
  }

  /** @throws {import('@domain/decision').DecisionNotFoundError} no such decision */
  cancel(decisionId: string, reason: string | null): Promise<DecisionView> {
    return this.close(decisionId, 'cancelled', reason);
  }

  private async close(
    decisionId: string,
    status: 'superseded' | 'cancelled',
    reason: string | null,
  ): Promise<DecisionView> {
    const decision = await foundDecision(this.decisions, decisionId);
    const next = decision.close(status, reason, this.clock.now());
    if (next === decision) {
      return viewOf(decision);
    }

    const settled = await this.decisions.settle(next);
    const view = viewOf(settled.decision);
    if (settled.won) {
      this.events.superseded(view);
    }

    return view;
  }
}
