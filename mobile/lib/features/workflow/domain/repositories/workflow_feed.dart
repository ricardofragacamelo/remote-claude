/// The watch of the runs, as the app's controllers see it (plan 32, B-40): the frames of the watch,
/// whether the socket is ready, and the two commands.
///
/// One watch, for the whole app, without a `runId` — the `seq` of the workflow watches is the
/// connection's, so one watch is what makes a hole in it a lost frame (D-65).
library;

import 'package:remote_claude/features/workflow/domain/entities/run_batch.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';

/// What a frame of the watch says.
sealed class WorkflowFeedUpdate {
  const WorkflowFeedUpdate();
}

/// The watch was taken, under [watchId], answering the command [commandId].
final class WorkflowWatching extends WorkflowFeedUpdate {
  const WorkflowWatching({required this.watchId, required this.commandId});

  final String watchId;
  final String? commandId;
}

/// An event of the watch, numbered by [seq].
sealed class WorkflowEvent extends WorkflowFeedUpdate {
  const WorkflowEvent({required this.watchId, required this.seq});

  final String watchId;
  final int seq;
}

/// The head of a run changed.
final class RunChanged extends WorkflowEvent {
  const RunChanged({required super.watchId, required super.seq, required this.run});

  final RunSummary run;
}

/// An entry of a run's timeline was written.
final class StepChanged extends WorkflowEvent {
  const StepChanged({
    required super.watchId,
    required super.seq,
    required this.runId,
    required this.step,
  });

  final String runId;
  final RunStep step;
}

/// An entry of a run ended with an error left open.
final class ErrorRaised extends WorkflowEvent {
  const ErrorRaised({
    required super.watchId,
    required super.seq,
    required this.runId,
    required this.stepSeq,
    required this.error,
  });

  final String runId;
  final int stepSeq;
  final RunError error;
}

/// A control or a remediation was applied to a run — from any screen.
final class RemediationApplied extends WorkflowEvent {
  const RemediationApplied({
    required super.watchId,
    required super.seq,
    required this.runId,
    required this.remediation,
  });

  final String runId;
  final RunRemediation remediation;
}

/// A workflow of the person changed — or, with no [workflowId], the global switch.
/// A batch of a run was added or moved (plan 34, B-09).
final class ItemChanged extends WorkflowEvent {
  const ItemChanged({
    required super.watchId,
    required super.seq,
    required this.runId,
    required this.item,
  });

  final String runId;
  final RunItem item;
}

final class DefinitionChanged extends WorkflowEvent {
  const DefinitionChanged({required super.watchId, required super.seq, this.workflowId});

  final String? workflowId;
}

/// An event this build cannot read: it still counts in the numbering, so it is not a lost frame.
final class UnreadWorkflowEvent extends WorkflowEvent {
  const UnreadWorkflowEvent({required super.watchId, required super.seq});
}

/// What the watch needs of the socket.
abstract interface class WorkflowFeed {
  Stream<WorkflowFeedUpdate> get updates;

  /// Whether the socket is ready, its current answer first, then as it changes.
  Stream<bool> get readiness;

  /// Sends `workflow.watch`; the id it left with, or `null` when nothing left.
  String? watch();

  /// Sends `workflow.unwatch`.
  bool unwatch(String watchId);
}
