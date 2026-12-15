import type { WorkflowActionsPayload } from '@remote-claude/contracts';

import { Controller, Get, Inject, UseGuards } from '@nestjs/common';

import { WorkflowActionCatalogue } from '@application/workflow';
import { BearerAuthGuard } from '../auth/bearer.guard';

/**
 * The catalogue of actions of `workflow@1` (plan 36, B-07; D-06): what the editor's palette, the
 * form of a node and the help of each field are drawn from. The same for every user — it is the
 * format and this installation, never anyone's data — and still behind the bearer (S-30).
 */
@Controller('workflow-actions')
@UseGuards(BearerAuthGuard)
export class WorkflowActionController {
  constructor(
    @Inject(WorkflowActionCatalogue) private readonly catalogue: WorkflowActionCatalogue,
  ) {}

  @Get()
  list(): WorkflowActionsPayload {
    return {
      actions: this.catalogue.list().map((action) => ({
        ...action,
        fields: action.fields.map((field) => ({ ...field, options: [...field.options] })),
      })),
      top: this.catalogue.top().map((field) => ({ ...field, options: [...field.options] })),
    };
  }
}
