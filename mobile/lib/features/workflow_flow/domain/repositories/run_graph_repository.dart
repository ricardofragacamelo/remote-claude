/// What the flow screens ask of the backend (plan 36, B-27).
library;

import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';

/// The graph of a run, and of a workflow without a run.
abstract interface class RunGraphRepository {
  /// Run [runId] on its flow — the states of batch [item], when given.
  Future<RunFlow> runGraph(String runId, {int? item});

  /// The graph of the active version of workflow [workflowId], or of its latest when none is
  /// active; `null` when that version has none (a text that does not read as a workflow).
  Future<FlowGraph?> workflowGraph(String workflowId);
}
