import { Controller, Get, Inject, UseGuards } from '@nestjs/common';

import type { WebhookAllowlistPayload } from '@remote-claude/contracts';

import { ListWebhooksUseCase } from '@application/workflow';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';

/**
 * The webhooks a person may call (plan 37, B-08; docs/architecture/shared/05-websocket-protocol.md):
 * `GET /webhooks/allowlist` — the entries of the allowlist file whose `users` name the caller, each with
 * its label, origin, path prefix and the names of its headers. Never a header's value (S-45, D-09).
 */
@Controller('webhooks')
@UseGuards(BearerAuthGuard)
export class WebhookAllowlistController {
  constructor(@Inject(ListWebhooksUseCase) private readonly list: ListWebhooksUseCase) {}

  @Get('allowlist')
  read(@CurrentUser() userId: UserId): WebhookAllowlistPayload {
    return { entries: this.list.execute(userId.value) };
  }
}
