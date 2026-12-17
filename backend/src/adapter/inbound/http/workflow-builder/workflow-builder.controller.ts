import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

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

import type { UserId } from '@domain/auth';
import { WorkflowBuilder } from '@application/workflow';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import {
  bindConversationSchema,
  builderTurnSchema,
  conversationIdSchema,
  openConversationSchema,
} from './workflow-builder.dto';
import type {
  BindConversationDto,
  BuilderTurnDto,
  OpenConversationDto,
} from './workflow-builder.dto';
import { toConversationPayload } from './workflow-builder.payload';

/**
 * The conversations with the workflow assistant (plan 38, B-08; plan 41, F1; ADR-032): open one, send
 * it a request, read where it is, hand it to the workflow it wrote and end it. The request and the
 * text never reach a log.
 */
@Controller('workflow-builder/conversations')
@UseGuards(BearerAuthGuard)
export class WorkflowBuilderController {
  constructor(@Inject(WorkflowBuilder) private readonly builder: WorkflowBuilder) {}

  @Post()
  @HttpCode(201)
  async open(
    @Body(new ZodPipe(openConversationSchema)) body: OpenConversationDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowBuilderConversation> {
    const conversation = await this.builder.open({ ...body, userId: userId.value });
    return toConversationPayload(conversation);
  }

  @Post(':id/turns')
  @HttpCode(202)
  @OmitFromLog('prompt', 'yaml')
  async turn(
    @Param('id', new ZodPipe(conversationIdSchema)) id: string,
    @Body(new ZodPipe(builderTurnSchema)) body: BuilderTurnDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowBuilderConversation> {
    return toConversationPayload(await this.builder.turn(id, userId.value, body));
  }

  @Get(':id')
  read(
    @Param('id', new ZodPipe(conversationIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): WorkflowBuilderConversation {
    return toConversationPayload(this.builder.read(id, userId.value));
  }

  /** Hands a conversation that wrote a workflow to the workflow made of it (plan 41, D-06). */
  @Patch(':id')
  async bind(
    @Param('id', new ZodPipe(conversationIdSchema)) id: string,
    @Body(new ZodPipe(bindConversationSchema)) body: BindConversationDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowBuilderConversation> {
    return toConversationPayload(await this.builder.bind(id, userId.value, body.workflowId));
  }

  @Delete(':id')
  @HttpCode(204)
  async end(
    @Param('id', new ZodPipe(conversationIdSchema)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<void> {
    await this.builder.end(id, userId.value);
  }
}
