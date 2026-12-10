/** The states of a run (proposal §8.3). */
export const RUN_STATUSES = [
  'queued',
  'running',
  'waiting',
  'paused',
  'succeeded',
  'failed',
  'stopped',
  'interrupted',
] as const;

export type RunStatus = (typeof RUN_STATUSES)[number];

/** The states of one execution of a step (proposal §8.3). */
export const STEP_STATUSES = [
  'pending',
  'running',
  'waiting',
  'succeeded',
  'failed',
  'skipped',
  'cancelled',
] as const;

export type StepStatus = (typeof STEP_STATUSES)[number];

/** What a step in `waiting`, or a run, waits for. */
export const WAIT_KINDS = [
  'turn',
  'close',
  'decision',
  'time',
  'capacity',
  'run',
  'condition',
  // The command of a verification (plan 34, B-12), run off the line of its run.
  'command',
] as const;

export type WaitKind = (typeof WAIT_KINDS)[number];

/** The states a run does not leave by itself — a remediation or a control may still move a `failed` one. */
export const SETTLED_RUN_STATUSES: readonly RunStatus[] = ['succeeded', 'failed', 'stopped'];

/** Whether a run in [status] is still in the engine's hands (active, waiting, paused or interrupted). */
export function isRunActive(status: RunStatus): boolean {
  return !SETTLED_RUN_STATUSES.includes(status);
}
