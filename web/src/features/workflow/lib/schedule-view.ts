import type { WorkflowSchedule, WorkflowScheduleMiss } from '@remote-claude/contracts';

/** The words of each reason a time was missed (plan 37, D-49) — another one is drawn generically. */
export const MISS_REASON_KEYS: Readonly<Record<string, string>> = {
  backendDown: 'workflow.missReason.backendDown',
  concurrency: 'workflow.missReason.concurrency',
  paused: 'workflow.missReason.paused',
  rate: 'workflow.missReason.rate',
  workspaceBusy: 'workflow.missReason.workspaceBusy',
};

/** The words of a reason, or of "another reason" for one this client does not know. */
export function missReasonKey(reason: string): string {
  return MISS_REASON_KEYS[reason] ?? 'workflow.missReason.unknown';
}

/**
 * How many times did not run: each record is one time and the `skipped` earlier ones of its stretch
 * (S-97) — three records, one with two skipped, are five times.
 */
export function missedTimes(missed: readonly WorkflowScheduleMiss[]): number {
  return missed.reduce((sum, miss) => sum + 1 + miss.skipped, 0);
}

/** Whether a schedule has anything missed to show. */
export function hasMissed(schedule: WorkflowSchedule): boolean {
  return schedule.missed.length > 0;
}
