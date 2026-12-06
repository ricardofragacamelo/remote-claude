import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import type { DecisionEvents, DecisionView } from '@application/decision';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** The names on the bus — `<module>.<fact in the past>`, like the events on the wire. */
export const DECISION_OPENED = 'decision.opened';
export const DECISION_ANSWERED = 'decision.answered';
export const DECISION_SUPERSEDED = 'decision.superseded';
export const DECISION_REMINDED = 'decision.reminded';

/** What travels on the bus with a reminder. */
export interface DecisionRemindedEvent {
  readonly decision: DecisionView;
  readonly step: number;
}

/**
 * The box's facts on the internal bus, over `EventEmitter2` (plan 31, B-06).
 *
 * Three kinds of consumer and the box knows none of them: the follows of the screens, the push of
 * `notification`, and whoever opened the decision (the workflow, from plan 32). **Publication never
 * throws**: a consumer that failed must not turn an answer that was written into an error. The log
 * says the id and the state — never a title or an answer.
 */
@Injectable()
export class EmitterDecisionEvents implements DecisionEvents {
  constructor(
    @Inject(EventEmitter2) private readonly emitter: EventEmitter2,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  opened(decision: DecisionView): void {
    this.publish(DECISION_OPENED, decision, decision);
  }

  answered(decision: DecisionView): void {
    this.publish(DECISION_ANSWERED, decision, decision);
  }

  superseded(decision: DecisionView): void {
    this.publish(DECISION_SUPERSEDED, decision, decision);
  }

  reminded(decision: DecisionView, step: number): void {
    this.publish(DECISION_REMINDED, decision, { decision, step } satisfies DecisionRemindedEvent);
  }

  private publish(name: string, decision: DecisionView, payload: unknown): void {
    const line = {
      op: 'decision.publish',
      layer: 'adapter',
      module: 'decision',
      event: name,
      decisionId: decision.id,
      status: decision.status,
    };

    this.logger.debug(line, `publishing ${name} on the internal bus`);
    try {
      this.emitter.emit(name, payload);
    } catch (error) {
      this.logger.error({ ...line, err: error }, `a consumer of ${name} failed`);
    }
  }
}
