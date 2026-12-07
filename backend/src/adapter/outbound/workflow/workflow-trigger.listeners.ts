import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import type { PermissionRequestedEvent } from '@application/permission';
import { factSubjectOf, SessionRegistry } from '@application/session';
import {
  SESSION_CLOSED_FACT,
  SESSION_PLAN_PROPOSED_FACT,
  SESSION_QUESTION_ASKED_FACT,
  SESSION_STARTED_FACT,
  SESSION_TURN_COMPLETED_FACT,
  TOOL_COMPLETED_FACT,
} from '@application/shared';
import type { SessionFact } from '@application/shared';
import { triggerFactOf, WorkflowTriggers } from '@application/workflow';
import type { TriggerFact } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { PERMISSION_REQUESTED } from '../permission/emitter-permission.events';

/**
 * The facts of the bus, heard by the triggers of the workflows (plan 32, B-17): every fact of a
 * session, and a request of permission — which a workflow only warns of (§12). A failure here is the
 * workflow's own, logged, and never reaches whoever published.
 */
@Injectable()
export class WorkflowTriggerListeners {
  constructor(
    @Inject(WorkflowTriggers) private readonly triggers: WorkflowTriggers,
    @Inject(SessionRegistry) private readonly registry: SessionRegistry,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(SESSION_STARTED_FACT)
  @OnEvent(SESSION_TURN_COMPLETED_FACT)
  @OnEvent(SESSION_CLOSED_FACT)
  @OnEvent(SESSION_QUESTION_ASKED_FACT)
  @OnEvent(SESSION_PLAN_PROPOSED_FACT)
  @OnEvent(TOOL_COMPLETED_FACT)
  async onSessionFact(fact: SessionFact): Promise<void> {
    await this.hear(triggerFactOf(fact));
  }

  @OnEvent(PERMISSION_REQUESTED)
  async onPermissionRequested(event: PermissionRequestedEvent): Promise<void> {
    const request = event.request;
    const live = this.registry.find(request.sessionId);
    if (live === null) {
      return;
    }
    const session = factSubjectOf(live.session, live.conversation);
    await this.hear({
      on: 'permission.requested',
      eventId: `permission:${request.id}`,
      userId: session.userId,
      depth: session.depth,
      data: {
        session,
        requestId: request.id,
        kind: request.interaction?.kind ?? null,
        riskHint: request.riskHint ?? null,
      },
    });
  }

  private async hear(fact: TriggerFact): Promise<void> {
    try {
      const outcomes = await this.triggers.onFact(fact);
      this.logger.debug(
        {
          op: 'workflow.trigger',
          layer: 'adapter',
          on: fact.on,
          eventId: fact.eventId,
          matched: outcomes.length,
        },
        'a fact met the triggers of the workflows',
      );
    } catch (error) {
      this.logger.error(
        {
          op: 'workflow.trigger',
          layer: 'adapter',
          on: fact.on,
          eventId: fact.eventId,
          err: error,
        },
        'the triggers of the workflows failed on a fact',
      );
    }
  }
}
