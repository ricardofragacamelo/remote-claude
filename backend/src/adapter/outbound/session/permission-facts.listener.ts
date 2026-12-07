import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import type { PermissionRequestedEvent } from '@application/permission';
import { factSubjectOf, SESSION_FACTS, SessionRegistry } from '@application/session';
import type { SessionFacts } from '@application/session';
import type { Clock } from '@domain/shared';
import { CLOCK } from '@application/shared';
import { PERMISSION_REQUESTED } from '../permission/emitter-permission.events';

/**
 * A session asking a structured question or proposing a plan, as a fact of the session (plan 32,
 * B-15): `session.questionAsked`, `session.planProposed`. The request is on the bus already; this
 * says it in the words of a session, with the session it is about. A request of a session no longer
 * live says nothing.
 */
@Injectable()
export class PermissionFactsListener {
  constructor(
    @Inject(SessionRegistry) private readonly registry: SessionRegistry,
    @Inject(SESSION_FACTS) private readonly facts: SessionFacts,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @OnEvent(PERMISSION_REQUESTED)
  onRequested(event: PermissionRequestedEvent): void {
    const request = event.request;
    const kind = request.interaction?.kind;
    const live = this.registry.find(request.sessionId);
    if ((kind !== 'question' && kind !== 'plan') || live === null) {
      return;
    }

    this.facts.publish({
      name: kind === 'question' ? 'session.questionAsked' : 'session.planProposed',
      at: this.clock.now(),
      session: factSubjectOf(live.session, live.conversation),
      requestId: request.id,
      interaction: { ...(request.interaction as unknown as Readonly<Record<string, unknown>>) },
    });
  }
}
