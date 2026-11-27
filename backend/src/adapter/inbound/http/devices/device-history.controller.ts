import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common';

import type { DeviceHistoryPayload } from '@remote-claude/contracts';

import { QueryDeviceHistoryUseCase } from '@application/audit';
import type { UserId } from '@domain/auth';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { pageOf } from '../audit/audit.dto';
import { deviceHistoryQuerySchema, toDeviceHistoryDto } from './device-history.dto';
import type { DeviceHistoryQuery } from './device-history.dto';

/**
 * `GET /devices/:deviceId/history` — what the trail knows about one device of the caller (plan 17,
 * B-13): the facts about it and the answers given from it.
 *
 * Under `/devices`, where the screen is, and served by the trail's read module — the only one given
 * a way to read the trail (`audit` is write-only to everybody else). `200` with the history; `400`
 * for a cursor or a `limit` out of format; `404` for a device that is not the caller's, or a pending
 * one the sweep removed — its facts stay in the trail.
 */
@Controller('devices')
@UseGuards(BearerAuthGuard)
export class DeviceHistoryController {
  constructor(
    @Inject(QueryDeviceHistoryUseCase) private readonly history: QueryDeviceHistoryUseCase,
  ) {}

  @Get(':deviceId/history')
  async read(
    @Param('deviceId') deviceId: string,
    @Query(new ZodPipe(deviceHistoryQuerySchema)) query: DeviceHistoryQuery,
    @CurrentUser() userId: UserId,
  ): Promise<DeviceHistoryPayload> {
    return toDeviceHistoryDto(
      await this.history.execute({
        userId,
        deviceId,
        ...pageOf(query),
      }),
    );
  }
}
