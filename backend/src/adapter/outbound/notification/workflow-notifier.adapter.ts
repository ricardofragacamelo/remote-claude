import { Inject, Injectable } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';

import { NotifyWorkflowRunUseCase } from '@application/notification';
import { NotifyAction, WorkflowActionRegistry } from '@application/workflow';
import type { NotifyChannel, WorkflowMessage, WorkflowNotifier } from '@application/workflow';
import { UserId } from '@domain/auth';
import { LOGGER, type Logger } from '@shared/logging/logger';

/**
 * The `notification` module as a `notify` step reaches it (plan 32, B-28): the owner's own words, to
 * the centre and the phone the step names. The handler of `notify` is registered from here — the
 * arrow points into `workflow`, which never imports `notification`.
 */
@Injectable()
export class NotificationWorkflowNotifier implements WorkflowNotifier, OnModuleInit {
  constructor(
    @Inject(NotifyWorkflowRunUseCase) private readonly notices: NotifyWorkflowRunUseCase,
    @Inject(WorkflowActionRegistry) private readonly actions: WorkflowActionRegistry,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  onModuleInit(): void {
    this.actions.register(new NotifyAction(this));
  }

  async notify(message: WorkflowMessage): Promise<readonly NotifyChannel[]> {
    const fields = {
      op: 'notification.record',
      layer: 'adapter',
      runId: message.runId,
      seq: message.seq,
      channels: message.channels,
      chars: message.message.length,
    };
    this.logger.debug(fields, 'a step of a run sends its owner a message');
    const reached = await this.notices.message({
      ...message,
      userId: UserId.create(message.userId),
    });
    this.logger.debug({ ...fields, reached }, 'the message of a step was delivered');
    return reached;
  }
}
