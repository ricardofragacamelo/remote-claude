import type { WorkflowRun } from '@remote-claude/contracts';

/**
 * The text of the exchange formats (plan 32, B-31; proposal §8.1): the record is put together by
 * the application, the adapter writes it. Plan 33 reuses it, adding the header in a comment (D-29).
 */
export interface WorkflowExchangeCodec {
  /**
   * The record of a run as `remote-claude/run@1` text — its fields, in their order, the steps in the
   * order of `seq`, each with when it ran in a comment that reads. Nothing the record does not keep.
   */
  runText(record: WorkflowRun): string;
}
