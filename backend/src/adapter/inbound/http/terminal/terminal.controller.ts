import { Body, Controller, Get, Inject, Put, Query, UseGuards } from '@nestjs/common';

import type { TerminalListPayload, TerminalProfilesPayload } from '@remote-claude/contracts';

import {
  ListTerminalsUseCase,
  ReadTerminalProfilesUseCase,
  SaveTerminalProfilesUseCase,
} from '@application/terminal';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentAuthTime, CurrentUser } from '../auth/bearer.guard';
import { ZodPipe } from '@shared/validation/zod.pipe';
import {
  listTerminalsSchema,
  saveTerminalProfilesSchema,
  toTerminalListDto,
  toTerminalProfilesDto,
} from './terminal.dto';
import type { ListTerminalsQueryDto, SaveTerminalProfilesDto } from './terminal.dto';

/**
 * The caller's own live terminals, read-only (plan 12, D-01, D-02, D-06).
 *
 * Everything that acts on a terminal — open, attach, input, resize, close — is `terminal.*` over the
 * WebSocket, never here. `GET /terminals` exists so the panel can ask "what is there, and would
 * opening one even work" without a `terminal.attach` per tab it reopens; `/terminals/profiles` is the
 * user's shell profiles and shell integration (B-14, B-15), which follow the user, not the browser.
 */
@Controller('terminals')
@UseGuards(BearerAuthGuard)
export class TerminalController {
  constructor(
    @Inject(ListTerminalsUseCase) private readonly list: ListTerminalsUseCase,
    @Inject(ReadTerminalProfilesUseCase) private readonly readProfiles: ReadTerminalProfilesUseCase,
    @Inject(SaveTerminalProfilesUseCase) private readonly saveProfiles: SaveTerminalProfilesUseCase,
  ) {}

  @Get()
  async read(
    @Query(new ZodPipe(listTerminalsSchema)) query: ListTerminalsQueryDto,
    @CurrentUser() userId: UserId,
    @CurrentAuthTime() authTime: Date | null,
  ): Promise<TerminalListPayload> {
    return toTerminalListDto(await this.list.execute({ userId, folder: query.folder, authTime }));
  }

  @Get('profiles')
  async profiles(@CurrentUser() userId: UserId): Promise<TerminalProfilesPayload> {
    return toTerminalProfilesDto(await this.readProfiles.execute(userId));
  }

  @Put('profiles')
  async save(
    @Body(new ZodPipe(saveTerminalProfilesSchema)) body: SaveTerminalProfilesDto,
    @CurrentUser() userId: UserId,
  ): Promise<TerminalProfilesPayload> {
    return toTerminalProfilesDto(
      await this.saveProfiles.execute(userId, {
        custom: body.custom,
        defaultProfile: body.defaultProfile,
        shellIntegration: body.shellIntegration,
      }),
    );
  }
}
