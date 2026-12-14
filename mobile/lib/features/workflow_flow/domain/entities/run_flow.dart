/// A run drawn on the flow of the version that ran (plan 36, B-27; D-14): the state of each node,
/// the edges it went through, where it is, its batches and the errors that wait. Computed by the
/// backend — the app never derives a state. Pure Dart.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';

/// The six states of a node in a run (proposal §16.4; D-15). One this build does not know is
/// [notRun] — drawn, never acted on.
enum NodeState { done, running, waiting, failed, skipped, notRun }

/// The state [name] stands for.
NodeState nodeStateNamed(String name) => NodeState.values.firstWhere(
  (NodeState each) => each.name == name,
  orElse: () => NodeState.notRun,
);

/// The state of one node in the run.
class NodeRun extends Equatable {
  const NodeRun({
    required this.node,
    required this.state,
    this.visits = 0,
    this.current = false,
    this.seqs = const <int>[],
  });

  final String node;
  final NodeState state;
  final int visits;

  /// The run is here.
  final bool current;

  /// Its executions, by `seq` of the timeline, oldest first.
  final List<int> seqs;

  @override
  List<Object?> get props => <Object?>[node, state, visits, current, seqs];
}

/// A batch of the run, for the batch selector of a group.
class FlowItem extends Equatable {
  const FlowItem({required this.loop, required this.index, required this.status, this.label});

  final String loop;
  final int index;

  /// The batch as written; `null` on an iteration of a `repeat`.
  final String? label;

  /// The state of the batch, as the wire names it.
  final String status;

  @override
  List<Object?> get props => <Object?>[loop, index, label, status];
}

/// An error of the run that still waits, with the remediations the server offers for it.
class FlowError extends Equatable {
  const FlowError({
    required this.seq,
    required this.node,
    this.item,
    this.remediations = const <String>[],
  });

  /// The entry of the timeline it belongs to.
  final int seq;
  final String node;
  final int? item;
  final List<String> remediations;

  @override
  List<Object?> get props => <Object?>[seq, node, item, remediations];
}

/// The run, on its flow.
class RunFlow extends Equatable {
  const RunFlow({
    required this.runId,
    required this.version,
    required this.graph,
    this.workflowId,
    this.imported = false,
    this.states = const <NodeRun>[],
    this.walked = const <String, int>{},
    this.items = const <FlowItem>[],
    this.item,
    this.current,
    this.errors = const <FlowError>[],
  });

  final String runId;
  final String? workflowId;

  /// The version drawn.
  final int version;

  /// An imported run: drawn with no remediation.
  final bool imported;
  final FlowGraph graph;
  final List<NodeRun> states;

  /// How many times the run went through each edge, by its id.
  final Map<String, int> walked;
  final List<FlowItem> items;

  /// The batch drawn; `null` for a run without batches.
  final int? item;

  /// The node the run is at; `null` once it ended.
  final String? current;
  final List<FlowError> errors;

  /// The state of node [id], or `null` when the server said nothing of it.
  NodeRun? stateOf(String id) {
    for (final NodeRun each in states) {
      if (each.node == id) {
        return each;
      }
    }
    return null;
  }

  /// The node a screen opened without one draws in relief: where the run stopped on an error, else
  /// where it is — `null` once it ended without one (plan 36, B-29).
  String? get relief => errors.isNotEmpty ? errors.first.node : current;

  /// The errors of node [id] that wait — of the batch drawn, when one is.
  List<FlowError> errorsOf(String id) => <FlowError>[
    for (final FlowError error in errors)
      if (error.node == id && (item == null || error.item == null || error.item == item)) error,
  ];

  @override
  List<Object?> get props => <Object?>[
    runId,
    workflowId,
    version,
    imported,
    graph,
    states,
    walked,
    items,
    item,
    current,
    errors,
  ];
}
