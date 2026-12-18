import { Controller, Get, Headers, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';

import type { MailStatusPayload } from '@remote-claude/contracts';

import { GetMailStatusUseCase, SendTestMailUseCase } from '@application/mail';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';

/**
 * The caller's mail (plan 37, B-07; docs/architecture/backend/03-modules.md#mail):
 *
 * - `GET /mail/status` — whether mail leaves this server, and the caller's own address (S-36);
 * - `POST /mail/test` — `202` once the server took a test mail to the caller, in the language of the
 *   `Accept-Language` (S-37); `409 MAIL_NO_ADDRESS`, `429 RATE_LIMITED` (`scope: 'testMail'`) and
 *   `503 SERVICE_UNAVAILABLE` through the one exception filter (S-38, S-39). No body: the screen reads
 *   the status again.
 */
@Controller('mail')
@UseGuards(BearerAuthGuard)
export class MailController {
  constructor(
    @Inject(GetMailStatusUseCase) private readonly status: GetMailStatusUseCase,
    @Inject(SendTestMailUseCase) private readonly sendTest: SendTestMailUseCase,
  ) {}

  @Get('status')
  async read(@CurrentUser() userId: UserId): Promise<MailStatusPayload> {
    const status = await this.status.execute(userId);
    return {
      configured: status.configured,
      address: status.address,
      lastTestAt: status.lastTestAt?.toISOString() ?? null,
    };
  }

  @Post('test')
  @HttpCode(202)
  async test(
    @CurrentUser() userId: UserId,
    @Headers('accept-language') acceptLanguage: string | undefined,
  ): Promise<void> {
    await this.sendTest.execute({ userId, acceptLanguage: acceptLanguage ?? null });
  }
}
