import type { WorkflowPatternsPayload } from '@remote-claude/contracts';

import { Controller, Get, Inject, UseGuards } from '@nestjs/common';

import { WorkflowPatternCatalogue } from '@application/workflow';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { BearerAuthGuard } from '../auth/bearer.guard';

/**
 * The ready-made patterns of `workflow@1` (plan 40, B-05; D-02): what the palette's tab of patterns
 * inserts. The same for every user — the format's, never anyone's data — and still behind the
 * bearer (S-19).
 */
@Controller('workflow-patterns')
@UseGuards(BearerAuthGuard)
export class WorkflowPatternController {
  constructor(
    @Inject(WorkflowPatternCatalogue) private readonly catalogue: WorkflowPatternCatalogue,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  @Get()
  list(): WorkflowPatternsPayload {
    const patterns = this.catalogue.list();
    this.logger.debug(
      { op: 'workflow.patterns', layer: 'adapter', count: patterns.length },
      'workflow patterns listed',
    );
    return { patterns: patterns.map((each) => ({ ...each })) };
  }
}
