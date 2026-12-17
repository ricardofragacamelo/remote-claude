import type {
  WorkflowDetailPayload,
  WorkflowRunStartedPayload,
  WorkflowTemplateListPayload,
} from '@remote-claude/contracts';

import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';

import { WorkflowTemplates } from '@application/workflow';
import type { TemplateRunRequest } from '@application/workflow';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import type { UserId } from '@domain/auth';
import { CallingDevice, callingFrom } from '../devices/calling-device';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import {
  idempotencyKeySchema,
  templateCustomizeSchema,
  templateIdSchema,
  templateRunSchema,
} from './workflow.dto';
import type { TemplateCustomizeDto, TemplateRunDto } from './workflow.dto';
import { toDetailPayload } from './workflow.payload';

/** The fields of a form, without what the client did not send. */
function formOf(body: Omit<TemplateRunDto, 'inputs'>): Omit<TemplateRunRequest, 'inputs'> {
  return {
    workspace: body.workspace,
    autonomy: body.autonomy,
    ...(body.engine === undefined ? {} : { engine: body.engine }),
    ...(body.model === undefined ? {} : { model: body.model }),
    ...(body.effort === undefined ? {} : { effort: body.effort }),
    ...(body.budgetUsd === undefined ? {} : { budgetUsd: body.budgetUsd }),
    ...(body.timeout === undefined ? {} : { timeout: body.timeout }),
    ...(body.commit === undefined ? {} : { commit: body.commit }),
  };
}

/**
 * The models of the product (plan 34, B-28, B-29): the catalogue, a run of one by its form, and
 * "Customise". The texts a person reads are keys (D-28); the client translates them.
 */
@Controller('workflow-templates')
@UseGuards(BearerAuthGuard)
export class WorkflowTemplateController {
  constructor(@Inject(WorkflowTemplates) private readonly templates: WorkflowTemplates) {}

  @Get()
  list(): WorkflowTemplateListPayload {
    return {
      templates: this.templates
        .catalogue()
        .map((template) => ({ ...template, inputs: [...template.inputs] })),
    };
  }

  /** `202` with the run — the same one for a request repeated with its `Idempotency-Key` (S-173). */
  @Post(':id/runs')
  @HttpCode(202)
  @OmitFromLog('inputs')
  run(
    @Param('id', new ZodPipe(templateIdSchema)) id: string,
    @Body(new ZodPipe(templateRunSchema)) body: TemplateRunDto,
    @Headers('idempotency-key') key: string | undefined,
    @CallingDevice() installId: string | null,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowRunStartedPayload> {
    const checked = new ZodPipe(idempotencyKeySchema).transform(key) as string | undefined;
    return this.templates.start(
      userId.value,
      id,
      { ...formOf(body), inputs: body.inputs },
      checked ?? null,
      callingFrom(installId),
    );
  }

  /** `201` with a workflow of the user's, inactive, in the words of the person (S-174). */
  @Post(':id/customize')
  @HttpCode(201)
  async customize(
    @Param('id', new ZodPipe(templateIdSchema)) id: string,
    @Body(new ZodPipe(templateCustomizeSchema)) body: TemplateCustomizeDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowDetailPayload> {
    return toDetailPayload(
      await this.templates.customize(userId.value, id, formOf(body), body.texts),
    );
  }
}
