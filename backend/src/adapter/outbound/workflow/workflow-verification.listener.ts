import { Inject, Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';

import { VerificationRelease } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { WORKFLOW_RUN_FINISHED } from './run-engine.adapters';
import type { WorkflowRunFinishedEvent } from './run-engine.adapters';

/**
 * The end of a run, for its verifications (plan 34, B-10, B-11): the command still running killed,
 * the rules granted for the run taken back. A failure here is logged and stays here — the run ended
 * anyway.
 */
@Injectable()
export class WorkflowVerificationListener {
  constructor(
    @Inject(VerificationRelease) private readonly release: VerificationRelease,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @OnEvent(WORKFLOW_RUN_FINISHED)
  async onRunFinished(event: WorkflowRunFinishedEvent): Promise<void> {
    const line = { op: 'workflow.verify.release', layer: 'adapter', runId: event.runId };
    try {
      const revoked = await this.release.ended(event.runId);
      this.logger.debug({ ...line, revoked }, 'what the verifications of a run held is released');
    } catch (error) {
      this.logger.warn(
        { ...line, err: error },
        'what the verifications of a run held was not released',
      );
    }
  }
}
