/// The words of the workflows and their runs, from the catalogue (plan 32, S-217) — a state, a
/// status, a control or an error this build does not know has its own word, never a raw name.
library;

import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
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
  _ => l10n.workflowRemediationUnknown,
};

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
    _ => l10n.workflowRunErrorUnknown,
  };
}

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
