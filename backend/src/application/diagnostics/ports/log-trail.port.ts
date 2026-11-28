import type { RecordAuditEventCommand } from '@application/audit';

/** Writes one fact of the trail — `RecordAuditEventUseCase`, seen from the reading of the log. */
export interface LogTrail {
  execute(command: RecordAuditEventCommand): Promise<string>;
}
