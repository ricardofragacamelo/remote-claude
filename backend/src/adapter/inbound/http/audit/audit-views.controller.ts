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
import { z } from 'zod';

import type { AuditViewListPayload, AuditViewResponsePayload } from '@remote-claude/contracts';

import { AUDIT_VIEW_LIMIT, ManageAuditViewsUseCase } from '@application/audit';
import type { AuditView } from '@application/audit';
import type { UserId } from '@domain/auth';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';

/** How large the filters of a view may be, as JSON — a search of `/audit`, never a document. */
const MAX_FILTERS_BYTES = 4_096;

const name = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .refine((value) => !/\p{Cc}/u.test(value), 'a name has no control character');

const filters = z
  .record(z.string(), z.unknown())
  .refine(
    (value) => Buffer.byteLength(JSON.stringify(value), 'utf8') <= MAX_FILTERS_BYTES,
    'the filters of a view are a search, not a document',
  );

export const saveViewSchema = z.object({
  name,
  filters,
  requestKey: z.string().min(8).max(64).optional(),
});
export type SaveViewBody = z.infer<typeof saveViewSchema>;

export const changeViewSchema = z
  .object({ name: name.optional(), filters: filters.optional() })
  .refine((body) => body.name !== undefined || body.filters !== undefined, 'nothing to change');
export type ChangeViewBody = z.infer<typeof changeViewSchema>;

const viewId = z.string().min(1).max(64);

/**
 * The saved views of the trail (plan 14, B-23, D-10) — preferences of the user, apart from the trail.
 * `404` for a view that does not exist, `403` for somebody else's, `409` for a name taken, `422` past
 * the ceiling; a save sent twice with the same `requestKey` is one view (S-103).
 */
@Controller('audit/views')
@UseGuards(BearerAuthGuard)
export class AuditViewsController {
  constructor(@Inject(ManageAuditViewsUseCase) private readonly views: ManageAuditViewsUseCase) {}

  @Get()
  async list(@CurrentUser() userId: UserId): Promise<AuditViewListPayload> {
    return { views: (await this.views.list(userId)).map(toViewDto), limit: AUDIT_VIEW_LIMIT };
  }

  @Post()
  async save(
    @Body(new ZodPipe(saveViewSchema)) body: SaveViewBody,
    @CurrentUser() userId: UserId,
  ): Promise<AuditViewResponsePayload> {
    return toViewDto(
      await this.views.save(userId, {
        name: body.name,
        filters: body.filters,
        requestKey: body.requestKey ?? null,
      }),
    );
  }

  @Patch(':viewId')
  async change(
    @Param('viewId', new ZodPipe(viewId)) id: string,
    @Body(new ZodPipe(changeViewSchema)) body: ChangeViewBody,
    @CurrentUser() userId: UserId,
  ): Promise<AuditViewResponsePayload> {
    return toViewDto(await this.views.change(userId, id, body));
  }

  @Delete(':viewId')
  @HttpCode(204)
  async remove(
    @Param('viewId', new ZodPipe(viewId)) id: string,
    @CurrentUser() userId: UserId,
  ): Promise<void> {
    await this.views.remove(userId, id);
  }
}

export function toViewDto(view: AuditView): AuditViewResponsePayload {
  return {
    id: view.id,
    name: view.name,
    filters: { ...view.filters },
    createdAt: view.createdAt.toISOString(),
    updatedAt: view.updatedAt.toISOString(),
  };
}
