import { Controller, HttpCode, Inject, Param, Post, UseGuards } from '@nestjs/common';

import type { DeviceTestPushPayload } from '@remote-claude/contracts';

import { SendTestPushUseCase } from '@application/notification';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';

/**
 * `POST /devices/:deviceId/test-push` — "does a notification reach this phone?" (plan 17, B-12).
 *
 * Under `/devices`, where the screen is, and served by `notification`, the module that knows how to
 * notify: `auth` cannot import `notification` (the arrow already points the other way), so the route
 * lives with its use case rather than with the other device routes.
 *
 * `200` only for a delivery; every other outcome is its own status — `409 DEVICE_NOT_REACHABLE`
 * with the reason, `502 PUSH_PROVIDER_FAILED`, `503 SERVICE_UNAVAILABLE`, `429 RATE_LIMITED` with
 * `Retry-After`, `404` — through the one exception filter. No recent login asked (D-12): a test
 * grants nothing.
 */
@Controller('devices')
@UseGuards(BearerAuthGuard)
export class DeviceTestPushController {
  constructor(@Inject(SendTestPushUseCase) private readonly sendTest: SendTestPushUseCase) {}

  @Post(':deviceId/test-push')
  @HttpCode(200)
  async test(
    @Param('deviceId') deviceId: string,
    @CurrentUser() userId: UserId,
  ): Promise<DeviceTestPushPayload> {
    const sent = await this.sendTest.execute({ userId, deviceId });

    return { outcome: sent.outcome, at: sent.at.toISOString() };
  }
}
