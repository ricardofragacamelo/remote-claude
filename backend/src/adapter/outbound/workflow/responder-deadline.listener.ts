import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import {
  PERMISSION_HANDED_OVER,
  PERMISSION_RESOLVED,
} from '@adapter/outbound/permission/emitter-permission.events';
import type { PermissionHandedOverEvent, PermissionResolvedEvent } from '@application/permission';
import type { PermissionRequest } from '@domain/permission';
import { Responders, WORKFLOW_SESSIONS } from '@application/workflow';
import type { WorkflowSessions } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * A request a responder was answering came back to the person — its deadline passed (plan 35,
 * S-82): the responder's turn is interrupted, and its step, woken by the end of the turn, finds the
 * request no longer the run's and fails with `timeout`. A failure here is said, never thrown: the
 * request is the person's already. The same when the person answered first, or the session that
 * asked closed (S-117): the turn has nothing left to answer, and its step ends `skipped`.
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
    this.interrupt(event.request);
  }

  @OnEvent(PERMISSION_RESOLVED)
  settled(event: PermissionResolvedEvent): void {
    // Its own answer ends its turn already; anybody else's leaves it answering for nothing.
    if (event.request.resolution?.via !== 'workflow') {
      this.interrupt(event.request);
    }
  }

  private interrupt(request: PermissionRequest): void {
    const sessionId = this.responders.sessionOf(request.id);
    if (sessionId === null) {
      return;
    }
    this.sessions.interrupt(sessionId, request.userId.value).catch((error: unknown) => {
      this.logger.warn(
        {
          op: 'workflow.responder',
          layer: 'adapter',
          sessionId,
          requestId: request.id,
          err: error,
        },
        'the responder of a request no longer the run`s could not be interrupted',
      );
    });
  }
}
