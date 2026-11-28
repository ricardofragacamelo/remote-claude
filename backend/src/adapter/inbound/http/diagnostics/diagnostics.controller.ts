import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';

import type {
  DiagnosticsCapabilitiesPayload,
  DiagnosticsLogFacetsPayload,
  DiagnosticsLogLevelPayload,
  DiagnosticsLogPagePayload,
  DiagnosticsLogTracePayload,
} from '@remote-claude/contracts';

import {
  ChangeLogLevelUseCase,
  ExportLogsUseCase,
  QueryLogsUseCase,
  ReadCapabilitiesUseCase,
} from '@application/diagnostics';
import type { LogExport } from '@application/diagnostics';
import type { UserId } from '@domain/auth';
import { ReadsTheLog } from '@shared/logging/reads-the-log.decorator';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { toLogFilter } from '../../log-filter.payload';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { dispositionOf } from '../files/content-disposition';
import {
  logFilterQuerySchema,
  logLevelBodySchema,
  logPageQuerySchema,
  traceIdSchema,
} from './diagnostics.dto';
import type { LogFilterQuery, LogLevelBody, LogPageQuery } from './diagnostics.dto';

/** How many lines of an export go to the socket at a time. */
const EXPORT_CHUNK_LINES = 1_000;

/**
 * The backend's own log, read back, and its level in execution (plan 18, B-14, B-15).
 *
 * Every route is Bearer (`401` without a credential, S-49), and every one that serves lines is for
 * the operator alone (`403`, S-35) and logs **only metadata** (`@ReadsTheLog`, S-25). The redaction
 * of the read is the use cases', before anything reaches this adapter.
 */
@Controller('diagnostics')
@UseGuards(BearerAuthGuard)
export class DiagnosticsController {
  constructor(
    @Inject(ReadCapabilitiesUseCase) private readonly capabilities: ReadCapabilitiesUseCase,
    @Inject(QueryLogsUseCase) private readonly query: QueryLogsUseCase,
    @Inject(ExportLogsUseCase) private readonly exporting: ExportLogsUseCase,
    @Inject(ChangeLogLevelUseCase) private readonly levels: ChangeLogLevelUseCase,
  ) {}

  /** What the screen may do for this caller — the one route of the logs open to everybody. */
  @Get('capabilities')
  readCapabilities(@CurrentUser() userId: UserId): DiagnosticsCapabilitiesPayload {
    return this.capabilities.execute(userId);
  }

  /** One page of the log, oldest first. */
  @Get('logs')
  @ReadsTheLog()
  readPage(
    @Query(new ZodPipe(logPageQuerySchema)) query: LogPageQuery,
    @CurrentUser() userId: UserId,
  ): DiagnosticsLogPagePayload {
    const { before, after, limit, ...filter } = query;

    return this.query.page(userId, {
      filter: toLogFilter(filter),
      ...(before === undefined ? {} : { before }),
      ...(after === undefined ? {} : { after }),
      limit,
    });
  }

  /** How many matching lines carry each module, operation and level. */
  @Get('logs/facets')
  @ReadsTheLog()
  readFacets(
    @Query(new ZodPipe(logFilterQuerySchema)) query: LogFilterQuery,
    @CurrentUser() userId: UserId,
  ): DiagnosticsLogFacetsPayload {
    return this.query.facets(userId, toLogFilter(query));
  }

  /** The chain of one `traceId` — empty, never `404`, when there is none. */
  @Get('logs/traces/:traceId')
  @ReadsTheLog()
  readTrace(
    @Param('traceId', new ZodPipe(traceIdSchema)) traceId: string,
    @CurrentUser() userId: UserId,
  ): DiagnosticsLogTracePayload {
    return this.query.trace(userId, traceId);
  }

  /**
   * The lines of the filter as a file of JSON lines — written to the trail before the first byte;
   * past the ceiling, the last line says where it was cut.
   */
  @Get('logs/export')
  @ReadsTheLog()
  async export(
    @Query(new ZodPipe(logFilterQuerySchema)) query: LogFilterQuery,
    @CurrentUser() userId: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const exported = await this.exporting.execute(userId, toLogFilter(query));

    response.status(200);
    response.setHeader('content-type', 'application/x-ndjson; charset=utf-8');
    response.setHeader('content-disposition', dispositionOf('attachment', fileNameOf(exported)));
    writeLines(response, exported);
  }

  @Get('log-level')
  readLevel(@CurrentUser() userId: UserId): DiagnosticsLogLevelPayload {
    return this.levels.read(userId);
  }

  /** The backend at a level, with no deadline: until the `DELETE` or the restart (D-06). */
  @Put('log-level')
  changeLevel(
    @Body(new ZodPipe(logLevelBodySchema)) body: LogLevelBody,
    @CurrentUser() userId: UserId,
  ): Promise<DiagnosticsLogLevelPayload> {
    return this.levels.change(userId, body.level);
  }

  /** Back to `LOG_LEVEL`. */
  @Delete('log-level')
  @HttpCode(200)
  revertLevel(@CurrentUser() userId: UserId): Promise<DiagnosticsLogLevelPayload> {
    return this.levels.revert(userId);
  }
}

/** `backend-log-<from>-<to>.ndjson` — the period, in a name a file system takes. */
function fileNameOf(exported: LogExport): string {
  const stamp = (instant: string | null): string =>
    instant === null ? 'start' : instant.replace(/[:.]/g, '').replace(/-/g, '');

  return `backend-log-${stamp(exported.from)}-${stamp(exported.to)}.ndjson`;
}

/** The lines, a chunk at a time, and the line that says where a cut export was cut. */
function writeLines(response: Response, exported: LogExport): void {
  for (let start = 0; start < exported.lines.length; start += EXPORT_CHUNK_LINES) {
    response.write(`${exported.lines.slice(start, start + EXPORT_CHUNK_LINES).join('\n')}\n`);
  }

  const cut = exported.cut;
  response.end(
    cut === null
      ? ''
      : `${JSON.stringify({ type: 'export.truncated', count: cut.count, limit: cut.limit })}\n`,
  );
}
