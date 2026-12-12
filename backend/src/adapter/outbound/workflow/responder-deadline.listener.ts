import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { PERMISSION_HANDED_OVER } from '@adapter/outbound/permission/emitter-permission.events';
import type { PermissionHandedOverEvent } from '@application/permission';
import { Responders, WORKFLOW_SESSIONS } from '@application/workflow';
import type { WorkflowSessions } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * A request a responder was answering came back to the person — its deadline passed (plan 35,
 * S-82): the responder's turn is interrupted, and its step, woken by the end of the turn, finds the
 * request no longer the run's and fails with `timeout`. A failure here is said, never thrown: the
 * request is the person's already.
 */
@Injectable()
export class InterruptResponderOnHandOver {
  constructor(
    @Inject(Responders) private readonly responders: Responders,
    @Inject(WORKFLOW_SESSIONS) private readonly sessions: WorkflowSessions,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(PERMISSION_HANDED_OVER)
  handle(event: PermissionHandedOverEvent): void {
    const sessionId = this.responders.sessionOf(event.request.id);
    if (sessionId === null) {
      return;
    }
    this.sessions.interrupt(sessionId, event.request.userId.value).catch((error: unknown) => {
      this.logger.warn(
        {
          op: 'workflow.responder',
          layer: 'adapter',
          sessionId,
          requestId: event.request.id,
          err: error,
        },
        'the responder of a request handed back could not be interrupted',
      );
    });
  }
}
