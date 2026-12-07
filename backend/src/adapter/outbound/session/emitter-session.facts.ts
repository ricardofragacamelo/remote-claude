import { randomUUID } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import type { SessionFacts } from '@application/session';
import type { SessionFact, SessionFactDraft } from '@application/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The facts of the sessions, on the internal bus (plan 32, B-15). Each gets the id of its occurrence
 * here — what a trigger is idempotent by (S-87). **Publication never throws** (S-68): the fact is
 * published inside a turn of the agent, and a listener's problem is its own. The log says the fact,
 * the session and the event — never a message.
 */
@Injectable()
export class EmitterSessionFacts implements SessionFacts {
  constructor(
    @Inject(EventEmitter2) private readonly emitter: EventEmitter2,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  publish(draft: SessionFactDraft): void {
    const fact = { ...draft, eventId: randomUUID() } as SessionFact;
    const context = {
      op: 'session.fact',
      layer: 'adapter',
      fact: fact.name,
      sessionId: fact.session.id,
      eventId: fact.eventId,
    };
    this.logger.debug(context, 'publishing a session fact on the internal bus');

    try {
      this.emitter.emit(fact.name, fact);
    } catch (error) {
      this.logger.error({ ...context, err: error }, `a consumer of ${fact.name} failed`);
    }
  }
}
