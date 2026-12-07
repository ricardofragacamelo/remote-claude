import type { WorkflowRunControlPayload } from '@remote-claude/contracts';

import { Body, Controller, HttpCode, Inject, Param, Post, UseGuards } from '@nestjs/common';

import { CLOCK } from '@application/shared';
import { WorkflowRunRemediations } from '@application/workflow';
import type { UserId } from '@domain/auth';
import type { Clock } from '@domain/shared';
import { CallingDevice } from '../devices/calling-device';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import { remediationSchema, runIdSchema } from './workflow.dto';
import type { RemediationDto } from './workflow.dto';
import { toRunSummary } from './workflow-run.payload';

/**
 * The runs of the workflows (plan 32, B-23). Every route is the caller's and only theirs: a run of
 * somebody else answers `404`, as one that does not exist. The text of a remediation never reaches
 * the I/O log.
 */
@Controller('workflow-runs')
@UseGuards(BearerAuthGuard)
export class WorkflowRunController {
  constructor(
    @Inject(WorkflowRunRemediations) private readonly remediations: WorkflowRunRemediations,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * A remediation of an open error (S-112…S-117): `202` with the run as it is now; `409` when the
   * error is no longer open, or does not offer the verb — with who remedied it.
   */
  @Post(':id/remediations')
  @HttpCode(202)
  @OmitFromLog('text')
  async remedy(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Body(new ZodPipe(remediationSchema)) body: RemediationDto,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunControlPayload> {
    const outcome = await this.remediations.apply({
      runId: id,
      userId: userId.value,
      error: body.error,
      action: body.action,
      ...(body.value === undefined ? {} : { value: body.value }),
      text: body.text ?? null,
      from: installId === null ? 'web' : 'mobile',
    });
    return { run: toRunSummary(outcome.run, this.clock.now()), applied: outcome.applied };
  }
}
