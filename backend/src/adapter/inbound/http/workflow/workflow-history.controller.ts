import type {
  WorkflowActivationListPayload,
  WorkflowStepStatsPayload,
} from '@remote-claude/contracts';

import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';

import { WorkflowActivationHistory, WorkflowStepStats } from '@application/workflow';
import type { UserId } from '@domain/auth';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { stepStatsQuerySchema, workflowIdSchema } from './workflow.dto';
import type { StepStatsQueryDto } from './workflow.dto';
import { toActivationsPayload, toStepStatsPayload } from './workflow.payload';

/**
 * What the history of a workflow says (plan 42, F2): the statistics by step of its last runs (B-07)
 * and the times each version was on (B-08). The owner's only: another person's workflow answers
 * `404` (S-49).
 */
@Controller('workflows/:id')
@UseGuards(BearerAuthGuard)
export class WorkflowHistoryController {
  constructor(
    @Inject(WorkflowStepStats) private readonly stats: WorkflowStepStats,
    @Inject(WorkflowActivationHistory) private readonly history: WorkflowActivationHistory,
  ) {}

  /** `runs` out of 1…50, or a `version` or a `trigger` it does not know, is `400` (S-46, S-147). */
  @Get('step-stats')
  async stepStats(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Query(new ZodPipe(stepStatsQuerySchema)) query: StepStatsQueryDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowStepStatsPayload> {
    return toStepStatsPayload(await this.stats.of(id, userId.value, query));
  }

  @Get('activations')
  async activations(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowActivationListPayload> {
    return toActivationsPayload(await this.history.of(id, userId.value));
  }
}
