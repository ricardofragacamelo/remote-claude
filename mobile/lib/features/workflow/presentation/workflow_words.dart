/// The words of the workflows and their runs, from the catalogue (plan 32, S-217) — a state, a
/// status, a control or an error this build does not know has its own word, never a raw name.
library;

import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_template.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// What [workflow] is now.
String workflowStateText(AppLocalizations l10n, WorkflowItem workflow) => switch (workflow.state) {
  WorkflowState.active => l10n.workflowsStateActive,
  WorkflowState.pending => l10n.workflowsStatePending(workflow.latestVersion),
  WorkflowState.inactive => l10n.workflowsStateInactive,
  WorkflowState.invalid => l10n.workflowsStateInvalid,
};

/// The word of a run's [status].
String runStatusText(AppLocalizations l10n, RunStatus status) => switch (status) {
  RunStatus.queued => l10n.workflowRunStatusQueued,
  RunStatus.running => l10n.workflowRunStatusRunning,
  RunStatus.waiting => l10n.workflowRunStatusWaiting,
  RunStatus.paused => l10n.workflowRunStatusPaused,
  RunStatus.succeeded => l10n.workflowRunStatusSucceeded,
  RunStatus.failed => l10n.workflowRunStatusFailed,
  RunStatus.stopped => l10n.workflowRunStatusStopped,
  RunStatus.interrupted => l10n.workflowRunStatusInterrupted,
  RunStatus.unknown => l10n.workflowRunStatusUnknown,
};

/// The word of a step's [status].
String stepStatusText(AppLocalizations l10n, StepStatus status) => switch (status) {
  StepStatus.pending => l10n.workflowStepStatusPending,
  StepStatus.running => l10n.workflowStepStatusRunning,
  StepStatus.waiting => l10n.workflowStepStatusWaiting,
  StepStatus.succeeded => l10n.workflowStepStatusSucceeded,
  StepStatus.failed => l10n.workflowStepStatusFailed,
  StepStatus.skipped => l10n.workflowStepStatusSkipped,
  StepStatus.cancelled => l10n.workflowStepStatusCancelled,
  StepStatus.unknown => l10n.workflowStepStatusUnknown,
};

/// The word of a [control].
String controlText(AppLocalizations l10n, RunControl control) => switch (control) {
  RunControl.pause => l10n.workflowControlPause,
  RunControl.resume => l10n.workflowControlResume,
  RunControl.stop => l10n.workflowControlStop,
  RunControl.abort => l10n.workflowControlAbort,
  RunControl.proceed => l10n.workflowControlContinue,
};

/// The word of the remediation [action] — the ones of plan 32, and one for any other.
String remediationText(AppLocalizations l10n, String action) => switch (action) {
  'retry' => l10n.workflowRemediationRetry,
  'stop' => l10n.workflowRemediationStop,
  'raiseLimitAndContinue' => l10n.workflowRemediationRaiseLimit,
  'resumeConversation' => l10n.workflowRemediationResumeConversation,
  'resumeWithOldVersion' => l10n.workflowRemediationOldVersion,
  'retryWithGuidance' => l10n.workflowRemediationRetryWithGuidance,
  'skipItem' => l10n.workflowRemediationSkipItem,
  'resumeFrom' => l10n.workflowRemediationResumeFrom,
  'grantRuleAndRetry' => l10n.workflowRemediationGrantRule,
  'takeOver' => l10n.workflowRemediationTakeOver,
  'editAndResume' => l10n.workflowRemediationEditAndResume,
  'ignoreAndContinue' => l10n.workflowRemediationIgnoreAndContinue,
  _ => l10n.workflowRemediationUnknown,
};

/// What a remediation sets in motion, said before it is chosen (plan 34, S-209) — `null` for one
/// this build does not know.
String? consequenceText(AppLocalizations l10n, String action) => switch (action) {
  'retry' => l10n.workflowConsequenceRetry,
  'stop' => l10n.workflowConsequenceStop,
  'raiseLimitAndContinue' => l10n.workflowConsequenceRaiseLimit,
  'resumeConversation' => l10n.workflowConsequenceResumeConversation,
  'resumeWithOldVersion' => l10n.workflowConsequenceOldVersion,
  'retryWithGuidance' => l10n.workflowConsequenceRetryWithGuidance,
  'skipItem' => l10n.workflowConsequenceSkipItem,
  'resumeFrom' => l10n.workflowConsequenceResumeFrom,
  'grantRuleAndRetry' => l10n.workflowConsequenceGrantRule,
  'takeOver' => l10n.workflowConsequenceTakeOver,
  'editAndResume' => l10n.workflowConsequenceEditAndResume,
  'ignoreAndContinue' => l10n.workflowConsequenceIgnoreAndContinue,
  _ => null,
};

/// The words of a state of a batch (plan 34, B-35).
String itemStatusText(AppLocalizations l10n, ItemStatus status) => switch (status) {
  ItemStatus.pending => l10n.workflowItemStatusPending,
  ItemStatus.running => l10n.workflowItemStatusRunning,
  ItemStatus.verifying => l10n.workflowItemStatusVerifying,
  ItemStatus.fixing => l10n.workflowItemStatusFixing,
  ItemStatus.blocked => l10n.workflowItemStatusBlocked,
  ItemStatus.done => l10n.workflowItemStatusDone,
  ItemStatus.skipped => l10n.workflowItemStatusSkipped,
  ItemStatus.failed => l10n.workflowItemStatusFailed,
  ItemStatus.unknown => l10n.workflowItemStatusUnknown,
};

/// The words of a control of a batch.
String itemControlText(AppLocalizations l10n, ItemControl control) => switch (control) {
  ItemControl.skip => l10n.workflowItemControlSkip,
  ItemControl.retry => l10n.workflowItemControlRetry,
  ItemControl.takeover => l10n.workflowItemControlTakeover,
  ItemControl.handback => l10n.workflowItemControlHandback,
};

/// The words of an autonomy profile, and what it means (plan 34, B-34).
(String, String) autonomyText(AppLocalizations l10n, AutonomyProfile profile) => switch (profile) {
  AutonomyProfile.supervised => (
    l10n.workflowAutonomySupervised,
    l10n.workflowAutonomySupervisedMeaning,
  ),
  AutonomyProfile.balanced => (l10n.workflowAutonomyBalanced, l10n.workflowAutonomyBalancedMeaning),
  AutonomyProfile.autonomous => (
    l10n.workflowAutonomyAutonomous,
    l10n.workflowAutonomyAutonomousMeaning,
  ),
};

/// The words of a commit policy.
String commitText(AppLocalizations l10n, CommitPolicy policy) => switch (policy) {
  CommitPolicy.perItem => l10n.workflowCommitPerItem,
  CommitPolicy.atEnd => l10n.workflowCommitAtEnd,
  CommitPolicy.never => l10n.workflowCommitNever,
};

/// The words of a model's key (`workflow.template.*`, D-28) — the key itself for one this build
/// does not know.
String templateText(AppLocalizations l10n, String key) => switch (key) {
  'workflow.template.batchesTitle' => l10n.workflowTemplateBatchesTitle,
  'workflow.template.batchesDescription' => l10n.workflowTemplateBatchesDescription,
  'workflow.template.untilDoneTitle' => l10n.workflowTemplateUntilDoneTitle,
  'workflow.template.untilDoneDescription' => l10n.workflowTemplateUntilDoneDescription,
  'workflow.template.workItemTitle' => l10n.workflowTemplateWorkItemTitle,
  'workflow.template.workItemDescription' => l10n.workflowTemplateWorkItemDescription,
  'workflow.template.inputSpec' => l10n.workflowTemplateInputSpec,
  'workflow.template.inputBatches' => l10n.workflowTemplateInputBatches,
  'workflow.template.inputVerify' => l10n.workflowTemplateInputVerify,
  'workflow.template.inputSize' => l10n.workflowTemplateInputSize,
  'workflow.template.inputItem' => l10n.workflowTemplateInputItem,
  'workflow.template.workItemApproveTitle' => l10n.workflowTemplateWorkItemApproveTitle,
  'workflow.template.workItemApprovePrompt' => l10n.workflowTemplateWorkItemApprovePrompt,
  _ => key,
};

/// The words of a text the engine wrote as a key with its parameters (plan 34, D-41) — a title, a
/// prompt, an option — or [fallback] for a key this build does not know.
String keyedText(AppLocalizations l10n, String? key, Map<String, String> params, String fallback) {
  String param(String name) => params[name] ?? '';
  return switch (key) {
    'workflow.decision.authorizeTitle' => l10n.workflowDecisionAuthorizeTitle(param('command')),
    'workflow.decision.authorizePrompt' => l10n.workflowDecisionAuthorizePrompt(
      param('command'),
      param('folder'),
    ),
    'workflow.decision.authorizeDuringRun' => l10n.workflowDecisionAuthorizeDuringRun,
    'workflow.decision.authorizeAlways' => l10n.workflowDecisionAuthorizeAlways,
    'workflow.decision.authorizeNo' => l10n.workflowDecisionAuthorizeNo,
    'workflow.decision.escalatedTitle' => l10n.workflowDecisionEscalatedTitle(
      param('item'),
      param('step'),
    ),
    'workflow.decision.escalatedPrompt' => l10n.workflowDecisionEscalatedPrompt,
    'workflow.decision.parkedTitle' => l10n.workflowDecisionParkedTitle(param('step')),
    'workflow.decision.preflightTitle' => l10n.workflowDecisionPreflightTitle(param('count')),
    'workflow.parked.approve' => l10n.workflowParkedApprove,
    'workflow.parked.reject' => l10n.workflowParkedReject,
    'workflow.parked.permissionPrompt' => l10n.workflowParkedPermissionPrompt(
      param('kind'),
      param('subject'),
    ),
    'workflow.parked.planPrompt' => l10n.workflowParkedPlanPrompt,
    'workflow.preflight.dirtyPrompt' => l10n.workflowPreflightDirtyPrompt(param('count')),
    'workflow.preflight.branchPrompt' => l10n.workflowPreflightBranchPrompt(param('branch')),
    'workflow.preflight.identityPrompt' => l10n.workflowPreflightIdentityPrompt(param('folder')),
    'workflow.preflight.budgetPrompt' => l10n.workflowPreflightBudgetPrompt(
      param('estimate'),
      param('batches'),
      param('budget'),
    ),
    'workflow.preflight.optionContinue' => l10n.workflowPreflightOptionContinue,
    'workflow.preflight.optionWorktree' => l10n.workflowPreflightOptionWorktree,
    'workflow.preflight.optionCancel' => l10n.workflowPreflightOptionCancel,
    'workflow.preflight.optionReuse' => l10n.workflowPreflightOptionReuse,
    'workflow.preflight.optionSuffix' => l10n.workflowPreflightOptionSuffix,
    'workflow.preflight.optionRaise' => l10n.workflowPreflightOptionRaise,
    _ => _remedyKeyText(l10n, key) ?? fallback,
  };
}

/// A remediation or its consequence named by its key (`workflow.remediation.*`,
/// `workflow.consequence.*`).
String? _remedyKeyText(AppLocalizations l10n, String? key) {
  if (key == null) {
    return null;
  }
  if (key.startsWith('workflow.remediation.')) {
    final String name = key.substring('workflow.remediation.'.length);
    final String text = remediationText(l10n, name);
    return text == l10n.workflowRemediationUnknown ? null : text;
  }
  return key.startsWith('workflow.consequence.')
      ? consequenceText(l10n, key.substring('workflow.consequence.'.length))
      : null;
}

/// What [error] says, by its kind, with its parameters.
String runErrorText(AppLocalizations l10n, RunError error) {
  String param(String name) => error.params[name] ?? '';
  return switch (error.kind) {
    'sessionFailed' => l10n.workflowRunErrorSessionFailed,
    'invalidOutput' => l10n.workflowRunErrorInvalidOutput,
    'permissionDenied' => l10n.workflowRunErrorPermissionDenied,
    'limitExceeded' => l10n.workflowRunErrorLimitExceeded(param('limit'), param('max')),
    'timeout' => l10n.workflowRunErrorTimeout,
    'interrupted' => l10n.workflowRunErrorInterrupted,
    'noCapacity' => l10n.workflowRunErrorNoCapacity,
    'deliveryFailed' => l10n.workflowRunErrorDeliveryFailed,
    'definitionChanged' => l10n.workflowRunErrorDefinitionChanged(param('action')),
    'verificationFailed' => l10n.workflowRunErrorVerificationFailed(param('exitCode')),
    'noProgress' => l10n.workflowRunErrorNoProgress,
    'invalidAnswer' => l10n.workflowRunErrorInvalidAnswer,
    _ => l10n.workflowRunErrorUnknown,
  };
}

/// The line under a failed delivery: its channel and what happened (plan 37, B-17) — `null` for any
/// other error, and for a notice, which names its channels rather than one.
String? deliveryText(AppLocalizations l10n, RunError error) {
  final String? channel = error.params['channel'];
  if (error.kind != 'deliveryFailed' || channel == null) {
    return null;
  }
  return l10n.workflowDeliveryVia(_channelText(l10n, channel), _outcomeText(l10n, error.params));
}

/// The word of a delivery's channel — a generic one for a channel this build does not know.
String _channelText(AppLocalizations l10n, String channel) => switch (channel) {
  'mail' => l10n.workflowDeliveryMail,
  'webhook' => l10n.workflowDeliveryWebhook,
  _ => l10n.workflowDeliveryChannel,
};

/// What happened to a delivery, from its `outcome` — and its `status`, for a server that answered.
String _outcomeText(AppLocalizations l10n, Map<String, String> params) {
  final String outcome = params['outcome'] ?? '';
  return switch (outcome) {
    'refused' => l10n.workflowDeliveryOutcomeRefused,
    'unreachable' => l10n.workflowDeliveryOutcomeUnreachable,
    'timeout' => l10n.workflowDeliveryOutcomeTimeout,
    'status' => l10n.workflowDeliveryOutcomeStatus(params['status'] ?? ''),
    'unknown' => l10n.workflowDeliveryOutcomeUnknown,
    'refusedByPolicy' => l10n.workflowDeliveryOutcomeRefusedByPolicy,
    'responseTooLarge' => l10n.workflowDeliveryOutcomeResponseTooLarge,
    _ => l10n.workflowDeliveryOutcomeOther(outcome),
  };
}

/// Why a scheduled time did not run (plan 37, B-17) — a generic word for a reason this build does
/// not know.
String missReasonText(AppLocalizations l10n, String reason) => switch (reason) {
  'backendDown' => l10n.workflowMissReasonBackendDown,
  'concurrency' => l10n.workflowMissReasonConcurrency,
  'paused' => l10n.workflowMissReasonPaused,
  'rate' => l10n.workflowMissReasonRate,
  'workspaceBusy' => l10n.workflowMissReasonWorkspaceBusy,
  _ => l10n.workflowMissReasonUnknown,
};

/// How long, as `1h 02m`, `3m 05s`, `12s` — empty while unknown.
String durationText(AppLocalizations l10n, int? milliseconds) {
  if (milliseconds == null) {
    return '';
  }
  final int seconds = (milliseconds / 1000).round();
  final int hours = seconds ~/ 3600;
  final int minutes = (seconds % 3600) ~/ 60;
  String two(int value) => value.toString().padLeft(2, '0');
  if (hours > 0) {
    return l10n.workflowDurationHours('$hours', two(minutes));
  }
  return minutes > 0
      ? l10n.workflowDurationMinutes('$minutes', two(seconds % 60))
      : l10n.workflowDurationSeconds('$seconds');
}

/// What a run spent — against its budget, when it has one.
String costText(AppLocalizations l10n, RunCost cost) {
  final String? budget = cost.budget;
  return budget == null
      ? l10n.workflowRunCost(cost.amount, cost.unit)
      : l10n.workflowRunCostOf(cost.amount, budget, cost.unit);
}

/// Who answered the request of an answer step, and why it went back to the person when it did
/// (plan 35, B-24, S-112) — `null` for a step that answers nothing.
String? answeredText(AppLocalizations l10n, RunStep step) {
  final String? back = step.handedOver;
  if (back != null) {
    return l10n.workflowAnsweredHandedOver(_handedOverReason(l10n, back));
  }
  return switch (step.answeredBy) {
    'fixed' => l10n.workflowAnsweredFixed,
    'responder' => l10n.workflowAnsweredResponder,
    'person' => l10n.workflowAnsweredPerson,
    _ => null,
  };
}

/// Why a request went back to the person, in the words the card says it with.
String _handedOverReason(AppLocalizations l10n, String reason) => switch (reason) {
  'unsure' => l10n.permissionHandedOverUnsure,
  'lowConfidence' => l10n.permissionHandedOverLowConfidence,
  'invalidAnswer' => l10n.permissionHandedOverInvalidAnswer,
  'invalidOutput' => l10n.permissionHandedOverInvalidOutput,
  'timeout' => l10n.permissionHandedOverTimeout,
  _ => l10n.permissionHandedOverFailed,
};

/// What was applied to an error, and from where — the run panel's and its flow's (plan 36, B-29).
String appliedText(AppLocalizations l10n, RunRemediation done) {
  final String action = remediationText(l10n, done.action);
  return done.from == 'mobile'
      ? l10n.workflowRunAppliedMobile(action)
      : l10n.workflowRunAppliedWeb(action);
}

/// Where the text of remediation [action] on the error of entry [seq] of [run] starts: the guidance
/// of the diagnosis, or a rule drafted from the command it refused.
String remedyDraftOf(WorkflowRun? run, int seq, String action) {
  final RunError? error = run?.steps.where((RunStep step) => step.seq == seq).firstOrNull?.error;
  if (action == 'retryWithGuidance') {
    return error?.guidance ?? '';
  }
  final String? command = error?.params['command'];
  return command == null ? '' : 'shell($command)';
}
