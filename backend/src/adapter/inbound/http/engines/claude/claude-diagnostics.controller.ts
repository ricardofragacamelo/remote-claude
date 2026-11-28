import { Controller, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';

import type { DiagnosticsProbeOutcomePayload } from '@remote-claude/contracts';

import { ProbeEngineUseCase } from '@application/engines/claude';
import type { UserId } from '@domain/auth';
import { BearerAuthGuard, CurrentUser } from '../../auth/bearer.guard';
import { toModelCheckDto } from './claude.controller';

/**
 * `POST /engines/claude/diagnostics/probe` — the active probe of the Claude extension (plan 18,
 * B-26, D-14): one real minimal prompt, for the operator, one at a time, paced and in the trail.
 *
 * | Status | When |
 * |---|---|
 * | `200` | the probe ran — what it found is the body, a failure included |
 * | `401` | no bearer, or an invalid one |
 * | `403` | the caller does not operate the installation |
 * | `409` | another probe is running |
 * | `429` | three probes in the last ten minutes, with `Retry-After` |
 * | `503` | the trail did not take it |
 */
@Controller()
@UseGuards(BearerAuthGuard)
export class ClaudeDiagnosticsController {
  constructor(@Inject(ProbeEngineUseCase) private readonly probe: ProbeEngineUseCase) {}

  @Post('engines/claude/diagnostics/probe')
  @HttpCode(200)
  async run(@CurrentUser() userId: UserId): Promise<DiagnosticsProbeOutcomePayload> {
    return toModelCheckDto(await this.probe.execute(userId));
  }
}
