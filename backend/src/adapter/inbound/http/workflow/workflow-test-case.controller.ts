import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import type {
  WorkflowTestCaseDetailPayload,
  WorkflowTestCaseListPayload,
  WorkflowTestCaseRunPayload,
} from '@remote-claude/contracts';

import { TEST_CASES_LIMIT, WorkflowTestCases } from '@application/workflow';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import * as dto from './workflow.dto';
import { toTestCasePayload, toTestCaseResultPayload } from './workflow.payload';

/** The id of a workflow and of one of its cases, as the routes name them. */
const WORKFLOW = new ZodPipe(dto.workflowIdSchema);
const CASE = new ZodPipe(dto.testCaseIdSchema);

/**
 * The test cases of a workflow (plan 42, B-05, D-04): the owner's only — another person's workflow or
 * case answers `404` (S-32) —, and run all at once over the text on the editor. The text and the
 * inputs never reach the I/O log.
 */
@Controller('workflows/:id/test-cases')
@UseGuards(BearerAuthGuard)
export class WorkflowTestCaseController {
  constructor(@Inject(WorkflowTestCases) private readonly cases: WorkflowTestCases) {}

  @Get()
  async list(
    @Param('id', WORKFLOW) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowTestCaseListPayload> {
    const cases = await this.cases.list(id, userId.value);
    return { cases: cases.map(toTestCasePayload), limit: TEST_CASES_LIMIT };
  }

  @Post()
  @OmitFromLog('inputs')
  async create(
    @Param('id', WORKFLOW) id: string,
    @Body(new ZodPipe(dto.testCaseSchema)) body: dto.TestCaseDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowTestCaseDetailPayload> {
    return toTestCasePayload(await this.cases.create(id, userId.value, body));
  }

  /** Every case over the text sent, in the order of their names (S-35). */
  @Post('run')
  @HttpCode(200)
  @OmitFromLog('yaml')
  async run(
    @Param('id', WORKFLOW) id: string,
    @Body(new ZodPipe(dto.workflowTextSchema)) body: dto.WorkflowTextDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowTestCaseRunPayload> {
    const results = await this.cases.runAll(id, userId.value, body.yaml);
    return { results: results.map(toTestCaseResultPayload) };
  }

  /** The whole case again: a rename sends the rest as it was. */
  @Patch(':caseId')
  @OmitFromLog('inputs')
  async change(
    @Param('id', WORKFLOW) id: string,
    @Param('caseId', CASE) caseId: string,
    @Body(new ZodPipe(dto.testCaseSchema)) body: dto.TestCaseDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowTestCaseDetailPayload> {
    return toTestCasePayload(await this.cases.change(id, userId.value, caseId, body));
  }

  @Delete(':caseId')
  @HttpCode(204)
  async remove(
    @Param('id', WORKFLOW) id: string,
    @Param('caseId', CASE) caseId: string,
    @CurrentUser() userId: UserId,
  ): Promise<void> {
    await this.cases.remove(id, userId.value, caseId);
  }
}
