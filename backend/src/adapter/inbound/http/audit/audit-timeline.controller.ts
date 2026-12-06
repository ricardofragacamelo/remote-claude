import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';

import type {
  AuditEventDetailPayload,
  AuditFacetsPayload,
  AuditInvocationDetailPayload,
  AuditSummaryPayload,
  AuditTimelinePagePayload,
  ToolDiffPayload,
} from '@remote-claude/contracts';

import {
  QueryAuditDetailUseCase,
  QueryAuditSummaryUseCase,
  QueryAuditTimelineUseCase,
} from '@application/audit';
import { SessionId } from '@domain/session';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { ZodPipe } from '@shared/validation/zod.pipe';
import {
  auditFacetsQuerySchema,
  auditFilterQuerySchema,
  auditIdSchema,
  auditTimelineQuerySchema,
  filterOf,
  invocationByToolUseQuerySchema,
  timelineRequestOf,
  toEventDto,
  toFacetsDto,
  toInvocationDetailDto,
  toSummaryDto,
  toTimelinePageDto,
} from './audit-timeline.dto';
import type {
  AuditFacetsQuery,
  AuditFilterQuery,
  AuditTimelineQuery,
  InvocationByToolUseQuery,
} from './audit-timeline.dto';

/**
 * The trail explained (plan 14, B-15): the timeline, one invocation and one fact by their permanent
 * addresses, the summary and the facets of a period.
 *
 * Read-only, in `AuditQueryModule`, and `GET /audit-entries` stays exactly as it was (S-70). The I/O
 * of each route is logged in `debug` by the HTTP interceptor and the queries by the reader — the
 * filters, the count and the duration, never an input of a tool (S-68).
 */
@Controller('audit')
@UseGuards(BearerAuthGuard)
export class AuditTimelineController {
  constructor(
    @Inject(QueryAuditTimelineUseCase) private readonly timeline: QueryAuditTimelineUseCase,
    @Inject(QueryAuditDetailUseCase) private readonly detail: QueryAuditDetailUseCase,
    @Inject(QueryAuditSummaryUseCase) private readonly summary: QueryAuditSummaryUseCase,
  ) {}

  @Get('timeline')
  async page(
    @Query(new ZodPipe(auditTimelineQuerySchema)) query: AuditTimelineQuery,
    @CurrentUser() userId: UserId,
  ): Promise<AuditTimelinePagePayload> {
    return toTimelinePageDto(await this.timeline.execute(timelineRequestOf(query, userId)));
  }

  @Get('invocations/:invocationId')
  async invocation(
    @Param('invocationId', new ZodPipe(auditIdSchema)) invocationId: string,
    @CurrentUser() userId: UserId,
  ): Promise<AuditInvocationDetailPayload> {
    return toInvocationDetailDto(await this.detail.invocation(userId, invocationId));
  }

  /** The diff of an invocation that wrote a file, from its recorded input (B-28, S-123). */
  @Get('invocations/:invocationId/diff')
  async diff(
    @Param('invocationId', new ZodPipe(auditIdSchema)) invocationId: string,
    @CurrentUser() userId: UserId,
  ): Promise<ToolDiffPayload> {
    return this.detail.diff(userId, invocationId);
  }

  @Get('invocations')
  async invocationByToolUse(
    @Query(new ZodPipe(invocationByToolUseQuerySchema)) query: InvocationByToolUseQuery,
    @CurrentUser() userId: UserId,
  ): Promise<AuditInvocationDetailPayload> {
    return toInvocationDetailDto(
      await this.detail.invocationByToolUse(
        userId,
        SessionId.create(query.sessionId),
        query.toolUseId,
      ),
    );
  }

  @Get('events/:eventId')
  async event(
    @Param('eventId', new ZodPipe(auditIdSchema)) eventId: string,
    @CurrentUser() userId: UserId,
  ): Promise<AuditEventDetailPayload> {
    return { event: toEventDto(await this.detail.event(userId, eventId)) };
  }

  @Get('summary')
  async periodSummary(
    @Query(new ZodPipe(auditFilterQuerySchema)) query: AuditFilterQuery,
    @CurrentUser() userId: UserId,
  ): Promise<AuditSummaryPayload> {
    return toSummaryDto(await this.summary.summary(filterOf(query, userId)));
  }

  @Get('facets')
  async facets(
    @Query(new ZodPipe(auditFacetsQuerySchema)) query: AuditFacetsQuery,
    @CurrentUser() userId: UserId,
  ): Promise<AuditFacetsPayload> {
    return toFacetsDto(
      await this.summary.facets(
        userId,
        query.from === undefined ? null : new Date(query.from),
        query.to === undefined ? null : new Date(query.to),
      ),
    );
  }
}
