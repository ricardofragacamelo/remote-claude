/** The words of each state of a run — named in full so the i18n check sees each key. */
export const RUN_STATUS_KEYS: Readonly<Record<string, string>> = {
  queued: 'workflow.runStatus.queued',
  running: 'workflow.runStatus.running',
  waiting: 'workflow.runStatus.waiting',
  paused: 'workflow.runStatus.paused',
  succeeded: 'workflow.runStatus.succeeded',
  failed: 'workflow.runStatus.failed',
  stopped: 'workflow.runStatus.stopped',
  interrupted: 'workflow.runStatus.interrupted',
};

/** The words of each state of a step. */
export const STEP_STATUS_KEYS: Readonly<Record<string, string>> = {
  pending: 'workflow.stepStatus.pending',
  running: 'workflow.stepStatus.running',
  waiting: 'workflow.stepStatus.waiting',
  succeeded: 'workflow.stepStatus.succeeded',
  failed: 'workflow.stepStatus.failed',
  skipped: 'workflow.stepStatus.skipped',
  cancelled: 'workflow.stepStatus.cancelled',
};

/** The words of each control. */
export const CONTROL_KEYS: Readonly<Record<string, string>> = {
  pause: 'workflow.control.pause',
  resume: 'workflow.control.resume',
  stop: 'workflow.control.stop',
  abort: 'workflow.control.abort',
  continue: 'workflow.control.continue',
};

/** The words of each remediation of plan 32 — another one is drawn by its name. */
export const REMEDIATION_KEYS: Readonly<Record<string, string>> = {
  retry: 'workflow.remediation.retry',
  stop: 'workflow.remediation.stop',
  raiseLimitAndContinue: 'workflow.remediation.raiseLimitAndContinue',
  resumeConversation: 'workflow.remediation.resumeConversation',
  resumeWithOldVersion: 'workflow.remediation.resumeWithOldVersion',
};

/** A key of [table], or [fallback] for a value this build does not know. */
export function keyOf(
  table: Readonly<Record<string, string>>,
  value: string,
  fallback: string,
): string {
  return table[value] ?? fallback;
}
