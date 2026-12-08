import { z } from 'zod';
import type { Response } from 'express';
import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { Res, UseGuards } from '@nestjs/common';

import type { ExportTarget, RunExported } from '@application/workflow';
import { RUN_EXPORT_FORMATS, RunExport } from '@application/workflow';
import type { UserId } from '@domain/auth';
import { runIdSchema } from './workflow.dto';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { LOGGER, type Logger } from '@shared/logging/logger';

/** What an export of one run asks for: the form. A missing or unknown one is `400` (S-31). */
export const runExportQuerySchema = z.object({ format: z.enum(RUN_EXPORT_FORMATS) });
export type RunExportQuery = z.infer<typeof runExportQuerySchema>;

/** What an export of many asks for: the runs — at least one (S-41); the ceiling is counted after. */
export const runExportManySchema = z.object({
  ids: z.array(z.string().min(1).max(128)).min(1).max(10_000),
});
export type RunExportManyDto = z.infer<typeof runExportManySchema>;

/**
 * `Content-Disposition` for [fileName]: an ASCII `filename` for the old clients, and `filename*` in
 * UTF-8 (RFC 5987) for the name with an accent (S-15).
 */
export function dispositionOf(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** The `Accept-Language` of the request [response] answers — `null` without one. */
function localeOf(response: Response): string | null {
  const header: unknown = response.req.headers['accept-language'];
  return typeof header === 'string' ? header : null;
}

/** The response, as a place an export writes to — with back-pressure, and knowing when the client went. */
function targetOf(response: Response): ExportTarget {
  let gone = false;
  response.on('close', () => {
    gone = !response.writableEnded;
  });
  return {
    get gone() {
      return gone;
    },
    start(file) {
      response.status(200);
      response.setHeader('content-type', file.contentType);
      response.setHeader('content-disposition', dispositionOf(file.fileName));
    },
    write(chunk) {
      return new Promise((resolve) => {
        if (gone || response.write(chunk)) {
          resolve();
          return;
        }
        response.once('drain', resolve);
        response.once('close', resolve);
      });
    },
  };
}

/**
 * The export of runs (plan 33, B-09, B-10; ADR-028): one run as its text, its package or its report;
 * many as a `.zip` of packages. The fact is in the trail before the first byte, and anything refused
 * — `400`, `404`, `422`, a trail that does not record — answers before any; a client that goes away
 * stops the reading (S-35). The line logged says the runs, the format, the size and the duration —
 * never a byte of what went out (S-37).
 */
@Controller('workflow-runs')
@UseGuards(BearerAuthGuard)
export class WorkflowRunExchangeController {
  constructor(
    @Inject(RunExport) private readonly exports: RunExport,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @Get(':id/export')
  async exportOne(
    @Param('id', new ZodPipe(runIdSchema)) id: string,
    @Query(new ZodPipe(runExportQuerySchema)) query: RunExportQuery,
    @CurrentUser() userId: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const asked = { op: 'workflowRun.export', ids: [id], format: query.format };
    await this.served(response, asked, (target, locale) =>
      this.exports.one(id, userId.value, query.format, locale, target),
    );
  }

  @Post('export')
  @HttpCode(200)
  async exportMany(
    @Body(new ZodPipe(runExportManySchema)) body: RunExportManyDto,
    @CurrentUser() owner: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const asked = { op: 'workflowRun.exportMany', ids: body.ids, format: 'zip' };
    await this.served(response, asked, (target, locale) =>
      this.exports.many(body.ids, owner.value, locale, target),
    );
  }

  /**
   * [work] written to [response], in the language of the request's `Accept-Language`. Refused before
   * the first byte, it throws, and the error envelope answers; failed after, the response is cut —
   * its headers are gone — and the log says why.
   */
  private async served(
    response: Response,
    asked: { readonly op: string; readonly ids: readonly string[]; readonly format: string },
    work: (target: ExportTarget, locale: string | null) => Promise<RunExported>,
  ): Promise<void> {
    const startedAt = Date.now();
    const target = targetOf(response);
    const context = {
      op: asked.op,
      layer: 'adapter',
      ids: asked.ids.slice(0, 50),
      format: asked.format,
    };
    let exported: RunExported;
    try {
      exported = await work(target, localeOf(response));
    } catch (error) {
      if (!response.headersSent) {
        throw error;
      }
      this.logger.warn({ ...context, err: error }, 'an export of runs was cut after it started');
      response.destroy(error instanceof Error ? error : undefined);
      return;
    }
    response.end();
    const { runs, bytes } = exported;
    this.logger.debug(
      { ...context, runs, bytes, aborted: target.gone, durationMs: Date.now() - startedAt },
      'runs exported',
    );
  }
}
