import type { AutonomyProfile, CommitPolicy } from '../types/workflow';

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

/** The words of each remediation of plans 32 and 34 — another one is drawn generically. */
export const REMEDIATION_KEYS: Readonly<Record<string, string>> = {
  retry: 'workflow.remediation.retry',
  stop: 'workflow.remediation.stop',
  raiseLimitAndContinue: 'workflow.remediation.raiseLimitAndContinue',
  resumeConversation: 'workflow.remediation.resumeConversation',
  resumeWithOldVersion: 'workflow.remediation.resumeWithOldVersion',
  retryWithGuidance: 'workflow.remediation.retryWithGuidance',
  skipItem: 'workflow.remediation.skipItem',
  resumeFrom: 'workflow.remediation.resumeFrom',
  grantRuleAndRetry: 'workflow.remediation.grantRuleAndRetry',
  takeOver: 'workflow.remediation.takeOver',
  editAndResume: 'workflow.remediation.editAndResume',
  ignoreAndContinue: 'workflow.remediation.ignoreAndContinue',
};

/**
 * What each remediation sets in motion, said before it is chosen (S-193) — the keys the backend puts
 * in a decision (`workflow.consequence.<name>`), named in full here so the i18n check sees each.
 */
export const CONSEQUENCE_KEYS: Readonly<Record<string, string>> = {
  retry: 'workflow.consequence.retry',
  stop: 'workflow.consequence.stop',
  raiseLimitAndContinue: 'workflow.consequence.raiseLimitAndContinue',
  resumeConversation: 'workflow.consequence.resumeConversation',
  resumeWithOldVersion: 'workflow.consequence.resumeWithOldVersion',
  retryWithGuidance: 'workflow.consequence.retryWithGuidance',
  skipItem: 'workflow.consequence.skipItem',
  resumeFrom: 'workflow.consequence.resumeFrom',
  grantRuleAndRetry: 'workflow.consequence.grantRuleAndRetry',
  takeOver: 'workflow.consequence.takeOver',
  editAndResume: 'workflow.consequence.editAndResume',
  ignoreAndContinue: 'workflow.consequence.ignoreAndContinue',
};

/**
 * The options of the preflight, as the backend names them (`workflow.preflight.option<Id>`, plan 34,
 * B-21) — listed so the i18n check sees each key the box translates.
 */
export const PREFLIGHT_OPTION_KEYS: readonly string[] = [
  'workflow.preflight.optionContinue',
  'workflow.preflight.optionWorktree',
  'workflow.preflight.optionCancel',
  'workflow.preflight.optionReuse',
  'workflow.preflight.optionSuffix',
  'workflow.preflight.optionRaise',
];

/** The words of each state of a batch (plan 34, B-31). */
export const ITEM_STATUS_KEYS: Readonly<Record<string, string>> = {
  pending: 'workflow.itemStatus.pending',
  running: 'workflow.itemStatus.running',
  verifying: 'workflow.itemStatus.verifying',
  fixing: 'workflow.itemStatus.fixing',
  blocked: 'workflow.itemStatus.blocked',
  done: 'workflow.itemStatus.done',
  skipped: 'workflow.itemStatus.skipped',
  failed: 'workflow.itemStatus.failed',
};

/** The words of each control of a batch (plan 34, B-32). */
export const ITEM_CONTROL_KEYS: Readonly<Record<string, string>> = {
  skip: 'workflow.itemControl.skip',
  retry: 'workflow.itemControl.retry',
  takeover: 'workflow.itemControl.takeover',
  handback: 'workflow.itemControl.handback',
};

/** The words of each autonomy profile, and what each means (plan 34, B-30). */
export const AUTONOMY_KEYS: Readonly<
  Record<AutonomyProfile, { readonly label: string; readonly meaning: string }>
> = {
  supervised: {
    label: 'workflow.autonomy.supervised',
    meaning: 'workflow.autonomy.supervisedMeaning',
  },
  balanced: { label: 'workflow.autonomy.balanced', meaning: 'workflow.autonomy.balancedMeaning' },
  autonomous: {
    label: 'workflow.autonomy.autonomous',
    meaning: 'workflow.autonomy.autonomousMeaning',
  },
};

/** The words of each commit policy (plan 34, B-30). */
export const COMMIT_KEYS: Readonly<Record<CommitPolicy, string>> = {
  perItem: 'workflow.commit.perItem',
  atEnd: 'workflow.commit.atEnd',
  never: 'workflow.commit.never',
};

/** A key of [table], or [fallback] for a value this build does not know. */
export function keyOf(
  table: Readonly<Record<string, string>>,
  value: string,
  fallback: string,
): string {
  return table[value] ?? fallback;
}

/**
 * Every key the models of the product are written with (plan 34, D-28) — what "Customize" sends in
 * the person's words (D-76), each named in full for the i18n check.
 */
export const TEMPLATE_TEXT_KEYS: readonly string[] = [
  'workflow.template.batchesDescription',
  'workflow.template.batchesTitle',
  'workflow.template.inputBatches',
  'workflow.template.inputItem',
  'workflow.template.inputSize',
  'workflow.template.inputSpec',
  'workflow.template.inputVerify',
  'workflow.template.untilDoneDescription',
  'workflow.template.untilDoneTitle',
  'workflow.template.workItemApprovePrompt',
  'workflow.template.workItemApproveTitle',
  'workflow.template.workItemDescription',
  'workflow.template.workItemTitle',
];
