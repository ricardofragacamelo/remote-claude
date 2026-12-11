/// The edge of the socket that watches the runs (plan 32, B-40).
///
/// It sends `workflow.watch` — with no `runId`: one watch for the whole app — and
/// `workflow.unwatch`, and turns `workflow.watching` and the five `workflow.*` events into
/// [WorkflowFeedUpdate]s, and nothing else. None of these frames names a session, so they reach the
/// observers of the socket; their `seq` is the connection's.
library;

import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/socket_feed.dart';
import 'package:remote_claude/features/workflow/data/mappers/workflow_run_mapper.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';

/// The five events of the watch.
const Set<String> _events = <String>{
  wire.workflowRunUpdatedType,
  wire.workflowStepUpdatedType,
  wire.workflowErrorRaisedType,
  wire.workflowRemediationAppliedType,
  wire.workflowItemUpdatedType,
  wire.workflowDefinitionChangedType,
  wire.workflowRunImportedType,
};

/// Reads and writes the frames of the watch of the runs.
class WorkflowWsDataSource extends SocketFeed<WorkflowFeedUpdate> implements WorkflowFeed {
  WorkflowWsDataSource(super.client, {super.logger})
    : super(name: 'workflow watch', op: LogOp.workflowWatch);

  @override
  String? watch() => open(wire.workflowWatchType);

  @override
  bool unwatch(String watchId) =>
      end(wire.workflowUnwatchType, <String, Object?>{'watchId': watchId});

  @override
  WorkflowFeedUpdate? updateOf(wire.Envelope frame) {
    final Map<String, Object?>? payload = frame.payload;
    final Object? watchId = payload?['watchId'];
    if (payload == null || watchId is! String) {
      return null;
    }
    if (frame.type == wire.workflowWatchingType) {
      return WorkflowWatching(watchId: watchId, commandId: frame.correlationId);
    }
    if (!_events.contains(frame.type)) {
      return null;
    }
    final int seq = frame.seq ?? 0;
    try {
      return _eventOf(frame.type, payload, watchId, seq);
    } on TypeError {
      // Counted, so the numbering stays whole; applied, never — the screen keeps what it had.
      return UnreadWorkflowEvent(watchId: watchId, seq: seq);
    }
  }
}

WorkflowEvent _eventOf(String type, Map<String, Object?> payload, String watchId, int seq) =>
    switch (type) {
      wire.workflowRunUpdatedType => RunChanged(
        watchId: watchId,
        seq: seq,
        run: runSummaryOf(wire.WorkflowRunUpdatedPayload.fromJson(payload).run),
      ),
      // An imported run comes into the open list as a run that started (plan 33, B-26).
      wire.workflowRunImportedType => RunChanged(
        watchId: watchId,
        seq: seq,
        run: runSummaryOf(wire.WorkflowRunImportedPayload.fromJson(payload).run),
      ),
      wire.workflowStepUpdatedType => _step(wire.WorkflowStepUpdatedPayload.fromJson(payload), seq),
      wire.workflowErrorRaisedType => _error(
        wire.WorkflowErrorRaisedPayload.fromJson(payload),
        seq,
      ),
      wire.workflowRemediationAppliedType => _remediation(
        wire.WorkflowRemediationAppliedPayload.fromJson(payload),
        seq,
      ),
      wire.workflowItemUpdatedType => _item(wire.WorkflowItemUpdatedPayload.fromJson(payload), seq),
      _ => DefinitionChanged(
        watchId: watchId,
        seq: seq,
        workflowId: wire.WorkflowDefinitionChangedPayload.fromJson(payload).workflowId,
      ),
    };

StepChanged _step(wire.WorkflowStepUpdatedPayload event, int seq) =>
    StepChanged(watchId: event.watchId, seq: seq, runId: event.runId, step: runStepOf(event.step));

ErrorRaised _error(wire.WorkflowErrorRaisedPayload event, int seq) => ErrorRaised(
  watchId: event.watchId,
  seq: seq,
  runId: event.runId,
  stepSeq: event.seq,
  error: runErrorOf(event.error),
);

RemediationApplied _remediation(wire.WorkflowRemediationAppliedPayload event, int seq) =>
    RemediationApplied(
      watchId: event.watchId,
      seq: seq,
      runId: event.runId,
      remediation: runRemediationOf(event.remediation),
    );

ItemChanged _item(wire.WorkflowItemUpdatedPayload event, int seq) =>
    ItemChanged(watchId: event.watchId, seq: seq, runId: event.runId, item: runItemOf(event.item));
