import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { RecordAuditEventUseCase } from '@application/audit';
import type {
  PermissionClaimedEvent,
  PermissionHandedOverEvent,
  PermissionResolvedEvent,
} from '@application/permission';
import type { PermissionRequest, WorkflowAnswerer } from '@domain/permission';
import type { AuditEventKind } from '@domain/audit';
import type { Clock } from '@domain/shared';
import { CLOCK } from '@application/shared';
import { LOGGER, type Logger } from '@shared/logging/logger';
import {
  PERMISSION_CLAIMED,
  PERMISSION_HANDED_OVER,
  PERMISSION_RESOLVED,
} from './emitter-permission.events';

/**
 * The trail of a question or a plan a workflow answers (plan 35, B-08): taken, answered, handed back
 * — facts of the owner's account, with the request, the workflow's name, the run and the reason;
 * never the question, the answer or the why. The decision line itself is the one every resolution
 * writes; these say who answered it, and that nobody was asked while the workflow did.
 *
 * Not awaited by anybody, and a failure is loud rather than silent: the durable record of what was
 * decided is `permission_requests`, written before any of this.
 */
@Injectable()
export class RecordWorkflowAnswerFacts {
  constructor(
    @Inject(RecordAuditEventUseCase) private readonly trail: RecordAuditEventUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @OnEvent(PERMISSION_CLAIMED)
  onClaimed(event: PermissionClaimedEvent): void {
    const answerer = event.request.handledBy;
    if (answerer !== null) {
      this.record('permission.workflowClaimed', event.request, answerer, {});
    }
  }

  @OnEvent(PERMISSION_RESOLVED)
  onResolved(event: PermissionResolvedEvent): void {
    const resolution = event.request.resolution;
    if (resolution?.via === 'workflow' && resolution.answeredBy !== undefined) {
      this.record('permission.workflowAnswered', event.request, resolution.answeredBy, {
        decision: resolution.decision,
      });
    }
  }

  @OnEvent(PERMISSION_HANDED_OVER)
  onHandedOver(event: PermissionHandedOverEvent): void {
    this.record('permission.handedOver', event.request, null, {
      reason: event.reason,
      recommended: event.request.recommendation !== null,
    });
  }

  private record(
    kind: AuditEventKind,
    request: PermissionRequest,
    answerer: WorkflowAnswerer | null,
    extra: Readonly<Record<string, unknown>>,
  ): void {
    void this.trail
      .execute({
        userId: request.userId,
        kind,
        subjectId: request.id,
        subjectLabel: answerer?.workflowName ?? request.interaction?.kind ?? request.tool.kind,
        details: {
          requestId: request.id,
          sessionId: request.sessionId.value,
          kind: request.interaction?.kind ?? null,
          ...(answerer === null
            ? {}
            : {
                workflowId: answerer.workflowId,
                workflowName: answerer.workflowName,
                runId: answerer.runId,
                step: answerer.step,
              }),
          ...extra,
        },
        at: request.resolution?.at ?? this.clock.now(),
      })
      .catch((error: unknown) => {
        this.logger.error(
          {
            op: 'audit.append',
            layer: 'adapter',
            kind,
            sessionId: request.sessionId.value,
            requestId: request.id,
            err: error,
          },
          'a fact of a workflow answer could not be written to the trail',
        );
      });
  }
}
