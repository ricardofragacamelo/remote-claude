import { Inject, Injectable } from '@nestjs/common';

import { RecordToolOutcomeUseCase } from '@application/audit';
import { SessionRegistry } from '@application/session';
import type { ToolOutcomeRecorder, ToolOutcomeReport } from '@application/session';
import { UserId } from '@domain/auth';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { linkOf, PendingInvocations } from './pending-invocations';

/** Who an outcome belongs to when neither the session nor the hook's memory knows — said, not guessed. */
const UNKNOWN_OWNER = UserId.create('unknown');

/**
 * The outcome of each invocation, joined to the audit trail (plan 14, B-08).
 *
 * It **records and never refuses**: the tool already ran. A write that fails costs an `error` line and
 * an invocation that reads "outcome not recorded" (S-11) — never the session, and never the turn.
 * The line of the I/O edge says the fact — tool, `toolUseId`, status, duration — and never an output.
 */
@Injectable()
export class AuditToolOutcomeRecorder implements ToolOutcomeRecorder {
  constructor(
    @Inject(RecordToolOutcomeUseCase) private readonly recordOutcome: RecordToolOutcomeUseCase,
    @Inject(SessionRegistry) private readonly registry: SessionRegistry,
    @Inject(PendingInvocations) private readonly pending: PendingInvocations,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async record(report: ToolOutcomeReport): Promise<void> {
    const remembered = this.pending.take(report.sessionId, report.toolUseId);
    const live = this.registry.find(report.sessionId);
    const fields = {
      op: 'audit.outcome',
      layer: 'adapter',
      sessionId: report.sessionId.value,
      toolUseId: report.toolUseId,
      toolName: report.toolName,
      status: report.status,
      durationMs: report.durationMs,
      exitCode: report.exitCode,
    };

    const result = await this.recordOutcome.execute({
      userId: remembered?.userId ?? live?.session.ownerId ?? UNKNOWN_OWNER,
      sessionId: report.sessionId,
      toolUseId: report.toolUseId,
      toolName: report.toolName,
      toolKind: report.tool.kind,
      outcome: {
        status: report.status,
        durationMs: report.durationMs,
        exitCode: report.exitCode,
      },
      link: remembered?.link ?? linkOf(live, report.promptId),
      at: report.at,
    });

    if (!result.written) {
      this.logger.error(
        { ...fields, err: result.cause },
        'the outcome of a tool could not be written to the trail — it reads "not recorded"',
      );
      return;
    }

    this.logger.debug({ ...fields, seq: result.seq }, 'tool outcome recorded');
  }
}
