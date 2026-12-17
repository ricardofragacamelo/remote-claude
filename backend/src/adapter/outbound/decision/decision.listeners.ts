import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { FollowDecisionsUseCase, ProjectPermissionsUseCase } from '@application/decision';
import type { DecisionChange, DecisionView } from '@application/decision';
import type { PermissionRequestedEvent, PermissionResolvedEvent } from '@application/permission';
import {
  PERMISSION_REQUESTED,
  PERMISSION_RESOLVED,
} from '@adapter/outbound/permission/emitter-permission.events';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { DECISION_ANSWERED, DECISION_OPENED, DECISION_SUPERSEDED } from './emitter-decision.events';
import { pendingPermissionOf } from './registry-pending-permissions';

/** DI token of the lifetime a rule granted from a request would have — what a projected card shows. */
export const DECISION_RULE_LIFETIME_MS = Symbol('decision rule lifetime');

/**
 * The pending requests of the sessions, told to the box (plan 31, B-07): asked → `decision.opened`;
 * answered by a person → `decision.answered`; refused by its deadline or closed with its session →
 * `decision.superseded`. A request a rule or "allow all" settled was never asked, so it was never in
 * the box and nothing is said of it. Nothing written, no push (D-13).
 */
@Injectable()
export class ProjectPermissionRequests {
  constructor(
    @Inject(ProjectPermissionsUseCase) private readonly project: ProjectPermissionsUseCase,
    @Inject(DECISION_RULE_LIFETIME_MS)
    private readonly lifetime: number | { readonly ruleLifetimeMs: number },
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** How long a rule granted now would live — read when a request is projected (ADR-033). */
  private get ruleLifetimeMs(): number {
    return typeof this.lifetime === 'number' ? this.lifetime : this.lifetime.ruleLifetimeMs;
  }

  @OnEvent(PERMISSION_REQUESTED)
  requested(event: PermissionRequestedEvent): void {
    this.run(event.request.id, () => {
      this.project.requested(pendingPermissionOf(event.request, this.ruleLifetimeMs));
    });
  }

  @OnEvent(PERMISSION_RESOLVED)
  resolved(event: PermissionResolvedEvent): void {
    const { request } = event;
    const resolution = request.resolution;
    if (resolution === null || resolution.via !== undefined) {
      return;
    }

    this.run(request.id, () => {
      this.project.settled(pendingPermissionOf(request, this.ruleLifetimeMs), {
        byPerson: !resolution.auto,
        at: resolution.at,
        from: resolution.resolvedFrom,
        deviceId: resolution.resolvedByDeviceId ?? null,
      });
    });
  }

  private run(requestId: string, act: () => void): void {
    try {
      act();
    } catch (error) {
      this.logger.warn(
        { op: 'decision.project', layer: 'adapter', module: 'decision', requestId, err: error },
        'a permission request could not be projected into the decision box',
      );
    }
  }
}

/** The facts of the box, told to the screens that follow it (B-09). */
@Injectable()
export class AnnounceDecisions {
  constructor(
    @Inject(FollowDecisionsUseCase) private readonly follows: FollowDecisionsUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(DECISION_OPENED)
  opened(decision: DecisionView): void {
    this.announce('opened', decision);
  }

  @OnEvent(DECISION_ANSWERED)
  answered(decision: DecisionView): void {
    this.announce('answered', decision);
  }

  @OnEvent(DECISION_SUPERSEDED)
  superseded(decision: DecisionView): void {
    this.announce('superseded', decision);
  }

  private announce(change: DecisionChange, decision: DecisionView): void {
    const told = this.follows.announce(change, decision);

    this.logger.debug(
      {
        op: 'decision.follow',
        layer: 'adapter',
        module: 'decision',
        change,
        decisionId: decision.id,
        told,
      },
      'decision announced to its follows',
    );
  }
}
