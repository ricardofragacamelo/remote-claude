import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Inject,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';

import type { InstallationSetting, InstallationSettingsPayload } from '@remote-claude/contracts';

import { InstallationSettingsUseCases } from '@application/installation-settings';
import type { UserId } from '@domain/auth';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { OmitFromLog } from '@shared/logging/omit-from-log.decorator';
import { settingPayload, settingsPayload } from './installation-settings.payload';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';

/**
 * What `PUT /installation-settings/:key` is sent. The length is the use case's to refuse, as the
 * validator's `max` (`422`), not a malformed body.
 */
const changeSchema = z.strictObject({ value: z.string() });

type ChangeBody = z.infer<typeof changeSchema>;

/** The revision an `If-Match` names, bare or quoted as an entity tag; `null` when absent. */
export function revisionOfIfMatch(header: string | undefined): string | null {
  const trimmed =
    header
      ?.trim()
      .replace(/^W\//, '')
      .replace(/^"(.*)"$/, '$1') ?? '';
  return trimmed === '' ? null : trimmed;
}

/**
 * The configuration of the installation on the screen (ADR-033): everybody signed in reads it, an
 * operator stores a value or restores the environment's, each naming the revision read.
 */
@Controller('installation-settings')
@UseGuards(BearerAuthGuard)
export class InstallationSettingsController {
  constructor(
    @Inject(InstallationSettingsUseCases) private readonly settings: InstallationSettingsUseCases,
  ) {}

  @Get()
  async list(@CurrentUser() userId: UserId): Promise<InstallationSettingsPayload> {
    return settingsPayload(await this.settings.list(userId));
  }

  // The value never reaches the I/O log — a caller may send what is a secret elsewhere (S-44).
  @Put(':key')
  @OmitFromLog('value')
  async change(
    @Param('key') key: string,
    @Body(new ZodPipe(changeSchema)) body: ChangeBody,
    @Headers('if-match') ifMatch: string | undefined,
    @CurrentUser() userId: UserId,
  ): Promise<InstallationSetting> {
    return settingPayload(
      await this.settings.change(userId, key, body.value, revisionOfIfMatch(ifMatch)),
    );
  }

  // `200` with the variable back at the environment's — the default status of a `DELETE`.
  @Delete(':key')
  async reset(
    @Param('key') key: string,
    @Headers('if-match') ifMatch: string | undefined,
    @CurrentUser() userId: UserId,
  ): Promise<InstallationSetting> {
    return settingPayload(await this.settings.reset(userId, key, revisionOfIfMatch(ifMatch)));
  }
}
