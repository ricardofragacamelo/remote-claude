import type {
  WorkflowExportedPayload,
  WorkflowImportPreviewPayload,
  WorkflowImportResultPayload,
} from '@remote-claude/contracts';

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { WorkflowExchange } from '@application/workflow';
import type { ImportSource, ImportTargets } from '@application/workflow';
import type { UserId } from '@domain/auth';
import type { WorkflowImportLimits } from '@domain/workflow';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { dispositionOf } from '../files/content-disposition';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import { InputValidationError } from '@shared/errors/input-validation.error';
import { readImportUpload } from './import-upload.reader';
import {
  exportManySchema,
  exportQuerySchema,
  exportToSchema,
  importBodySchema,
  importQuerySchema,
  importTargetsSchema,
  workflowIdSchema,
} from './workflow.dto';
import type { ExportManyDto, ExportToDto } from './workflow.dto';
import { toCheckPayload } from './workflow.payload';

/** What the import is told of its ceilings, by the composition. */
export const WORKFLOW_IMPORT_LIMITS = Symbol('WorkflowImportLimits');

/**
 * The exchange of workflows (plan 32, B-32, B-33): a version out as its `.yaml`, many as a `.zip`,
 * one into an allowed folder; files in — pasted, uploaded or from a folder — previewed, then saved
 * as new versions, never active. The text of a workflow never reaches the I/O log.
 */
@Controller('workflows')
@UseGuards(BearerAuthGuard)
export class WorkflowExchangeController {
  constructor(
    @Inject(WorkflowExchange) private readonly exchange: WorkflowExchange,
    @Inject(WORKFLOW_IMPORT_LIMITS) private readonly limits: WorkflowImportLimits,
  ) {}

  /** `<name>.yaml`, the text of the version byte for byte — the active one, or the latest (S-163). */
  @Get(':id/export')
  async exportOne(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Query(new ZodPipe(exportQuerySchema)) query: { version?: number | undefined },
    @CurrentUser() userId: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.exchange.exportOne(id, userId.value, query.version ?? null);
    response.status(200);
    response.setHeader('content-type', 'text/yaml; charset=utf-8');
    response.setHeader('content-disposition', dispositionOf('attachment', file.fileName));
    response.end(file.text);
  }

  /** A `.zip` of one `.yaml` per workflow, names made unique (S-165). */
  @Post('export')
  @HttpCode(200)
  async exportMany(
    @Body(new ZodPipe(exportManySchema)) body: ExportManyDto,
    @CurrentUser() userId: UserId,
    @Res() response: Response,
  ): Promise<void> {
    const bytes = await this.exchange.exportMany(body.ids, userId.value);
    response.status(200);
    response.setHeader('content-type', 'application/zip');
    response.setHeader('content-disposition', dispositionOf('attachment', 'workflows.zip'));
    response.end(Buffer.from(bytes));
  }

  /** Into an allowed folder, never over a file without its version (D-31, S-166, S-167). */
  @Post(':id/export-to')
  @HttpCode(201)
  async exportTo(
    @Param('id', new ZodPipe(workflowIdSchema)) id: string,
    @Body(new ZodPipe(exportToSchema)) body: ExportToDto,
    @CurrentUser() userId: UserId,
  ): Promise<WorkflowExportedPayload> {
    return this.exchange.exportTo(id, userId.value, {
      workspace: body.workspace,
      path: body.path,
      ifMatch: body.ifMatch ?? null,
      version: body.version ?? null,
    });
  }

  /**
   * `?preview=true`: what importing would do, nothing saved (S-169); without it, saved — `201` with
   * each version, inactive (S-170). JSON (`{ yaml }` or `{ workspace, path }`) or a multipart `file`.
   */
  @Post('import')
  @OmitFromLog('yaml')
  async import(
    @Query(new ZodPipe(importQuerySchema)) query: { preview: 'true' | 'false' },
    @CurrentUser() userId: UserId,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WorkflowImportPreviewPayload | WorkflowImportResultPayload> {
    const { source, targets } = await this.sourceOf(request);
    if (query.preview === 'true') {
      response.status(200);
      const previews = await this.exchange.preview(source, userId.value);
      return {
        files: previews.map((preview) => ({
          fileName: preview.fileName,
          name: preview.name,
          check: toCheckPayload(preview.check),
          suggested: preview.suggested,
          sameAsLatest: preview.sameAsLatest,
        })),
      };
    }
    response.status(201);
    return { imported: [...(await this.exchange.importFiles(source, userId.value, targets))] };
  }

  /** Where the files come from, and where each goes. */
  private async sourceOf(
    request: Request,
  ): Promise<{ readonly source: ImportSource; readonly targets: ImportTargets }> {
    if (typeof request.is('multipart/form-data') === 'string') {
      const upload = await readImportUpload(
        request,
        Math.max(this.limits.zipBytes, this.limits.fileBytes),
      );
      return {
        source: { kind: 'upload', fileName: upload.fileName, bytes: upload.bytes },
        targets: upload.targets === null ? {} : targetsOf(upload.targets),
      };
    }
    const body = importBodySchema.safeParse(request.body);
    if (!body.success) {
      throw new InputValidationError([{ field: 'body', rule: 'importSource' }]);
    }
    const targets = body.data.targets ?? {};
    return 'yaml' in body.data
      ? {
          source: { kind: 'text', yaml: body.data.yaml, fileName: body.data.fileName ?? null },
          targets,
        }
      : {
          source: { kind: 'folder', workspace: body.data.workspace, path: body.data.path },
          targets,
        };
  }
}

/** The `targets` field of a multipart import. @throws {InputValidationError} not the map it should be */
function targetsOf(raw: string): ImportTargets {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new InputValidationError([{ field: 'targets', rule: 'json' }]);
  }
  const checked = importTargetsSchema.safeParse(parsed);
  if (!checked.success) {
    throw new InputValidationError([{ field: 'targets', rule: 'targets' }]);
  }
  return checked.data;
}
