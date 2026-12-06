import { Decision } from '@domain/decision';
import type { DecisionOpening } from '@domain/decision';
import type { Clock, IdGenerator } from '@domain/shared';
import { viewOf } from './decision-view';
import type { DecisionView } from './decision-view';
import type { DecisionEvents } from './ports/decision-events.port';
import type { DecisionRepository } from './ports/decision.repository';

/**
 * Opens a decision — the door the workflow of plans 32 and 34 comes in by (B-06, D-01).
 *
 * Idempotent by the key whoever opens gives (an execution, a step, a visit): the same key returns the
 * same decision, with no second row and no second `decision.opened` (S-25). The arrow points into
 * the box: it never learns who opened it, and the answer goes back on the bus.
 *
 * @throws {import('@domain/decision').DecisionInvalidError} a decision that cannot be drawn
 */
export class OpenDecisionUseCase {
  constructor(
    private readonly decisions: DecisionRepository,
    private readonly events: DecisionEvents,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(opening: DecisionOpening): Promise<DecisionView> {
    const decision = Decision.open(this.ids.next(), opening, this.clock.now());
    const opened = await this.decisions.open(decision);
    const view = viewOf(opened.decision);

    if (opened.created) {
      this.events.opened(view);
    }

    return view;
  }
}
