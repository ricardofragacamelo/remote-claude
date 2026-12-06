import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import type { DecisionView } from '@application/decision';
import { NotifyDecisionUseCase } from '@application/notification';
import { UserId } from '@domain/auth';
import {
  DECISION_ANSWERED,
  DECISION_OPENED,
  DECISION_REMINDED,
  DECISION_SUPERSEDED,
} from '@adapter/outbound/decision/emitter-decision.events';
import type { DecisionRemindedEvent } from '@adapter/outbound/decision/emitter-decision.events';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The consumer that tells the phones about the decisions of the box (plan 31, B-10, D-13): one push
 * per decision opened, withdrawn when it closes, and a reminder at each step due. A **projected**
 * permission request is skipped — the permission push is its only one (D-02). Nothing waits: the
 * producer is an answer being written, and a provider must never be in its path.
 */
@Injectable()
export class NotifyOnDecision {
  constructor(
    @Inject(NotifyDecisionUseCase) private readonly notify: NotifyDecisionUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(DECISION_REMINDED)
  reminded(event: DecisionRemindedEvent): void {
    this.run(event.decision, 'reminded', (push) => this.notify.reminded(push));
  }

  @OnEvent(DECISION_OPENED)
  opened(decision: DecisionView): void {
    this.run(decision, 'opened', (push) => this.notify.opened(push));
  }

  @OnEvent(DECISION_ANSWERED)
  answered(decision: DecisionView): void {
    this.run(decision, 'closed', (push) => this.notify.closedDecision(push));
  }

  @OnEvent(DECISION_SUPERSEDED)
  superseded(decision: DecisionView): void {
    this.run(decision, 'closed', (push) => this.notify.closedDecision(push));
  }

  private run(
    decision: DecisionView,
    what: string,
    act: (push: { readonly userId: UserId; readonly decisionId: string }) => Promise<unknown>,
  ): void {
    if (decision.permissionRequestId !== null) {
      return;
    }

    const line = {
      op: 'push.send',
      layer: 'adapter',
      module: 'notification',
      kind: 'decision',
      what,
      decisionId: decision.id,
    };

    void act({ userId: UserId.create(decision.userId), decisionId: decision.id })
      .then((outcome) => {
        this.logger.debug({ ...line, outcome }, 'the devices of this user were told of a decision');
      })
      .catch((error: unknown) => {
        this.logger.warn({ ...line, err: error }, 'the devices could not be told of a decision');
      });
  }
}
