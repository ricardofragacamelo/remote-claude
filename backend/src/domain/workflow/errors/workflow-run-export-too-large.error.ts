import { DomainError } from '@domain/shared';

/** What exporting many runs counted before a byte left (plan 33, D-07). */
export interface RunExportCount {
  /** How many runs, at most. */
  readonly limit: number;
  /** How many were asked. */
  readonly count: number;
  /** Their size, summed. */
  readonly bytes: number;
  /** The size, summed, at most. */
  readonly maxBytes: number;
}

/**
 * Exporting many runs above the ceiling of runs or of their summed size — `422`, counted before the
 * first byte, as the trail's export does (ADR-026, ADR-028).
 */
export class WorkflowRunExportTooLargeError extends DomainError {
  readonly code = 'WORKFLOW_RUN_EXPORT_TOO_LARGE';
  readonly messageKey = 'workflow.error.runExportTooLarge';

  constructor(readonly count: RunExportCount) {
    super(`export of ${String(count.count)} runs (${String(count.bytes)} bytes) over the ceiling`, {
      ...count,
    });
  }
}
