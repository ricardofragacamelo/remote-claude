import { Body, Controller, Get, Inject, Param, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';

import type {
  UsageBreakdownPagePayload,
  UsageDetailPayload,
  UsageFacetsPayload,
  UsageSettingsPayload,
  UsageSummaryPayload,
  UsageTimeseriesPayload,
} from '@remote-claude/contracts';

import { ExportUsageUseCase, QueryUsageUseCase, UsageSettingsUseCases } from '@application/usage';
import type { TurnSubject, UsageExport, UsageQuery } from '@application/usage';
import type { UserId } from '@domain/auth';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { dispositionOf } from '../files/content-disposition';
import { BOM, headerOf, rowLine } from './usage-csv';
import {
  breakdownQuerySchema,
  detailQuerySchema,
  exportQuerySchema,
  facetsQuerySchema,
  settingsBodySchema,
  summaryQuerySchema,
  timeseriesQuerySchema,
  UsageQueryPipe,
} from './usage.dto';
import type {
  BreakdownQuery,
  DetailQuery,
  ExportQuery,
  FacetsQuery,
  SettingsBody,
  SummaryQuery,
  TimeseriesQuery,
} from './usage.dto';
import {
  breakdownPayload,
  detailPayload,
  settingsPayload,
  summaryPayload,
  timeseriesPayload,
} from './usage.presenter';

/** The filters of a query string as the use cases take them. */
function queryOf(query: SummaryQuery): UsageQuery {
  return {
    from: query.from ?? null,
    to: query.to ?? null,
    timeZone: query.tz ?? null,
    models: query.model ?? [],
    folder: query.folder ?? null,
  };
}

/**
 * The usage screen's reads, its settings and its export (plan 16, B-10, B-13).
 *
 * Bearer on every route (`401` without a credential, S-48), and the user always the token's — no
 * parameter chooses whose usage is read (S-40). A detail of somebody else is `403`, one with no turn
 * `404` (S-41).
 */
@Controller('usage')
@UseGuards(BearerAuthGuard)
export class UsageController {
  constructor(
    @Inject(QueryUsageUseCase) private readonly queries: QueryUsageUseCase,
    @Inject(ExportUsageUseCase) private readonly exporting: ExportUsageUseCase,
    @Inject(UsageSettingsUseCases) private readonly settings: UsageSettingsUseCases,
  ) {}

  @Get('summary')
  async summary(
    @Query(new UsageQueryPipe(summaryQuerySchema)) query: SummaryQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageSummaryPayload> {
    return summaryPayload(await this.queries.summary(userId.value, queryOf(query)));
  }

  @Get('timeseries')
  async timeseries(
    @Query(new UsageQueryPipe(timeseriesQuerySchema)) query: TimeseriesQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageTimeseriesPayload> {
    return timeseriesPayload(
      await this.queries.timeseries(userId.value, {
        ...queryOf(query),
        granularity: query.granularity ?? null,
      }),
    );
  }

  @Get('breakdown')
  async breakdown(
    @Query(new UsageQueryPipe(breakdownQuerySchema)) query: BreakdownQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageBreakdownPagePayload> {
    return breakdownPayload(
      await this.queries.breakdown(userId.value, {
        ...queryOf(query),
        dimension: query.dimension,
        sort: query.sort,
        order: query.order,
        search: query.q ?? null,
        cursor: query.cursor ?? null,
        limit: query.limit,
      }),
    );
  }

  @Get('facets')
  facets(
    @Query(new UsageQueryPipe(facetsQuerySchema)) query: FacetsQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageFacetsPayload> {
    return this.queries.facets(userId.value, {
      from: query.from ?? null,
      to: query.to ?? null,
      timeZone: query.tz ?? null,
    }) as Promise<UsageFacetsPayload>;
  }

  @Get('sessions/:sessionId')
  async session(
    @Param('sessionId') sessionId: string,
    @Query(new ZodPipe(detailQuerySchema)) query: DetailQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageDetailPayload> {
    return this.detail(userId, { kind: 'session', sessionId }, query);
  }

  @Get('conversations/:engine/:conversationId')
  async conversation(
    @Param('engine') engine: string,
    @Param('conversationId') conversationId: string,
    @Query(new ZodPipe(detailQuerySchema)) query: DetailQuery,
    @CurrentUser() userId: UserId,
  ): Promise<UsageDetailPayload> {
    return this.detail(userId, { kind: 'conversation', engine, conversationId }, query);
  }

  /**
   * The CSV of the filters asked, streamed page by page: refused before the first byte past the
   * ceiling (S-51), and a client that goes away stops the reading (S-53).
   */
  @Get('export.csv')
  async export(
    @Query(new UsageQueryPipe(exportQuerySchema)) query: ExportQuery,
    @CurrentUser() userId: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const exported = await this.exporting.execute(userId.value, queryOf(query), query.level);

    response.status(200);
    response.setHeader('content-type', 'text/csv; charset=utf-8');
    response.setHeader('content-disposition', dispositionOf('attachment', exported.fileName));
    await writeCsv(response, exported, query.level);
  }

  private async detail(
    userId: UserId,
    subject: TurnSubject,
    query: DetailQuery,
  ): Promise<UsageDetailPayload> {
    return detailPayload(await this.queries.detail(userId.value, subject, query.cursor ?? null));
  }

  @Get('settings')
  async readSettings(@CurrentUser() userId: UserId): Promise<UsageSettingsPayload> {
    return settingsPayload(await this.settings.read(userId.value));
  }

  @Put('settings')
  async writeSettings(
    @Body(new ZodPipe(settingsBodySchema)) body: SettingsBody,
    @CurrentUser() userId: UserId,
  ): Promise<UsageSettingsPayload> {
    return settingsPayload(await this.settings.update(userId.value, body));
  }
}

/**
 * Writes the rows as they come, and stops reading the moment the client is gone — the generator of
 * the repository is closed by the `return`, and no page more is asked of the database (S-53).
 */
async function writeCsv(
  response: Response,
  exported: UsageExport,
  level: ExportQuery['level'],
): Promise<void> {
  let gone = false;
  response.on('close', () => {
    gone = true;
  });

  response.write(BOM + headerOf(level));

  for await (const row of exported.rows) {
    if (gone) {
      return;
    }
    response.write(rowLine(row, level, exported.timeZone));
  }

  response.end();
}
