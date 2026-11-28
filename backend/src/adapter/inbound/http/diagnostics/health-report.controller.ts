import { Body, Controller, Get, HttpCode, Inject, Post, UseGuards } from '@nestjs/common';

import type { DiagnosticsHealthReportPayload } from '@remote-claude/contracts';

import { RunHealthChecksUseCase } from '@application/diagnostics';
import type { UserId } from '@domain/auth';
import { currentTraceId } from '@shared/logging/trace-context';
import { ZodPipe } from '@shared/validation/zod.pipe';
import { BearerAuthGuard, CurrentUser } from '../auth/bearer.guard';
import { healthRunBodySchema } from './diagnostics.dto';
import type { HealthRunBody } from './diagnostics.dto';

/**
 * The health of the installation, item by item (plan 18, B-28) — for whoever is signed in, with
 * what reveals the machine filtered by role in the use case (D-09).
 *
 * | Status | When |
 * |---|---|
 * | `200` | the report — **items in `fail` included**: the reading worked, and the failure is its content (S-107) |
 * | `400` | a body that is not one, or a check that does not exist |
 * | `401` | no bearer, or an invalid one |
 * | `429` | "check again" more than six times a minute, with `Retry-After` (S-88) |
 *
 * Never `503`: the public `GET /health` is the one a load balancer reads, and it is not this (S-106).
 */
@Controller('diagnostics/health')
@UseGuards(BearerAuthGuard)
export class HealthReportController {
  constructor(@Inject(RunHealthChecksUseCase) private readonly health: RunHealthChecksUseCase) {}

  /** The report, the one of the last 30 s when there is one. */
  @Get()
  read(@CurrentUser() userId: UserId): Promise<DiagnosticsHealthReportPayload> {
    return this.health.read(userId, currentTraceId());
  }

  /** Checks again — every check, or the ones named. */
  @Post('run')
  @HttpCode(200)
  run(
    @Body(new ZodPipe(healthRunBodySchema)) body: HealthRunBody,
    @CurrentUser() userId: UserId,
  ): Promise<DiagnosticsHealthReportPayload> {
    return this.health.run(userId, currentTraceId(), body.checks);
  }
}
