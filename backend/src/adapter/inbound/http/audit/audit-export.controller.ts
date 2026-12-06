import { Controller, Get, Inject, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';

import { EXPORT_FORMATS, ExportAuditUseCase } from '@application/audit';
import type { UserId } from '@domain/auth';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { csvHeader, csvLine, jsonLine } from './audit-export.format';
import { auditFilterFields, filterOf, periodInOrder, PERIOD_REFUSAL } from './audit-timeline.dto';

/** What an export asks for: the format, and the filters of the timeline. */
export const auditExportQuerySchema = z
  .object({ ...auditFilterFields, format: z.enum(EXPORT_FORMATS) })
  .refine(periodInOrder, PERIOD_REFUSAL);
export type AuditExportQuery = z.infer<typeof auditExportQuerySchema>;

/** How each format is served. */
const SERVED = {
  jsonl: { type: 'application/x-ndjson; charset=utf-8', head: '', line: jsonLine },
  csv: { type: 'text/csv; charset=utf-8', head: csvHeader(), line: csvLine },
} as const;

/**
 * `GET /audit/export` (plan 14, B-31, ADR-026): the filtered trail as a file — JSON Lines or CSV —,
 * written page after page by the list's own reader. A client that goes away stops the reading
 * (S-132); the `audit.exported` already recorded says what was asked. The line logged says the
 * filter, the format, the count and the duration — never a line of what went out.
 */
@Controller('audit/export')
@UseGuards(BearerAuthGuard)
export class AuditExportController {
  constructor(
    @Inject(ExportAuditUseCase) private readonly exports: ExportAuditUseCase,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @Get()
  async export(
    @Query(new ZodPipe(auditExportQuerySchema)) query: AuditExportQuery,
    @CurrentUser() userId: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const startedAt = Date.now();
    const { format, ...asked } = query;
    const started = await this.exports.start({ filter: filterOf(asked, userId), format, asked });
    const served = SERVED[format];
    let gone = false;
    response.on('close', () => {
      gone = !response.writableEnded;
    });

    response.status(200);
    response.setHeader('content-type', served.type);
    response.setHeader('content-disposition', `attachment; filename="audit-trail.${format}"`);
    response.write(served.head);

    let written = 0;
    for await (const page of started.pages(() => gone)) {
      for (const view of page) {
        response.write(served.line(view));
        written += 1;
      }
    }
    response.end();

    this.logger.debug(
      {
        op: 'audit.export',
        layer: 'adapter',
        format,
        filter: asked,
        count: started.count,
        written,
        aborted: gone,
        durationMs: Date.now() - startedAt,
      },
      'trail exported',
    );
  }
}
