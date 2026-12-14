/// Reads the flow's bodies as the app's entities (plan 36, B-27) — the generated types are the wire,
/// kept out of the domain like every other mapper of the app. A body that is not the shape is
/// `null`, which the repository turns into a failure.
library;

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';

/// Reads [body] with [read], or `null` when it is not a map or not the shape [read] expects.
T? _readBody<T>(Object? body, T Function(Map<String, Object?> json) read) {
  final Map<String, Object?>? json = body is Map<String, Object?> ? body : null;
  try {
    return json == null ? null : read(json);
  } on TypeError {
    return null;
  }
}

FlowNode _nodeOf(wire.WorkflowGraphNode node) => FlowNode(
  id: node.id,
  name: node.name,
  kind: nodeKindNamed(node.kind),
  group: node.group,
  box: FlowBox(
    x: node.position.x.toDouble(),
    y: node.position.y.toDouble(),
    width: node.position.width.toDouble(),
    height: node.position.height.toDouble(),
  ),
  errors: node.errors.length,
  unreachable: node.unreachable,
);

FlowEdge _edgeOf(wire.WorkflowGraphEdge edge) => FlowEdge(
  id: edge.id,
  from: edge.from,
  to: edge.to,
  kind: edgeKindNamed(edge.kind),
  condition: edge.condition,
  maxVisits: edge.maxVisits,
  points: <FlowPoint>[
    for (final wire.WorkflowGraphPoint point in edge.points)
      FlowPoint(point.x.toDouble(), point.y.toDouble()),
  ],
);

/// One graph of the wire.
FlowGraph flowGraphOf(wire.WorkflowGraph graph) => FlowGraph(
  nodes: <FlowNode>[for (final wire.WorkflowGraphNode node in graph.nodes) _nodeOf(node)],
  edges: <FlowEdge>[for (final wire.WorkflowGraphEdge edge in graph.edges) _edgeOf(edge)],
  groups: <FlowGroup>[
    for (final wire.WorkflowGraphGroup group in graph.groups)
      FlowGroup(id: group.id, children: group.children, collapsed: group.collapsed),
  ],
  width: graph.width.toDouble(),
  height: graph.height.toDouble(),
);

/// `GET /workflow-runs/:id/graph` as the run on its flow.
RunFlow? runFlowFrom(Object? body) => _readBody(body, (Map<String, Object?> json) {
  final wire.WorkflowRunGraph run = wire.WorkflowRunGraph.fromJson(json);
  return RunFlow(
    runId: run.runId,
    workflowId: run.workflowId,
    version: run.version,
    imported: run.imported,
    graph: flowGraphOf(run.graph),
    states: <NodeRun>[
      for (final wire.WorkflowRunNodeState state in run.states)
        NodeRun(
          node: state.node,
          state: nodeStateNamed(state.state),
          visits: state.visits,
          current: state.current,
          seqs: state.seqs,
        ),
    ],
    walked: <String, int>{
      for (final wire.WorkflowRunEdgeState edge in run.edges) edge.edge: edge.count,
    },
    items: <FlowItem>[
      for (final wire.WorkflowRunGraphItem item in run.items)
        FlowItem(loop: item.loop, index: item.index, label: item.label, status: item.status),
    ],
    item: run.item,
    current: run.current,
    errors: <FlowError>[
      for (final wire.WorkflowRunGraphError error in run.errors)
        FlowError(
          seq: error.seq,
          node: error.node,
          item: error.item,
          remediations: error.remediations,
        ),
    ],
  );
});

/// Which version of `GET /workflows/:id` is drawn: the active one, or the latest when none is
/// active — and its graph, when it is the latest the body already carries (`null` otherwise, or
/// when it has none).
({int version, bool latest, FlowGraph? graph})? versionToDrawFrom(Object? body) =>
    _readBody(body, (Map<String, Object?> json) {
      final wire.WorkflowDetailPayload detail = wire.WorkflowDetailPayload.fromJson(json);
      final int latest = detail.latest.head.number;
      final int version = detail.active?.version ?? latest;
      final wire.WorkflowGraph? graph = detail.latest.graph;
      return (
        version: version,
        latest: version == latest,
        graph: graph == null ? null : flowGraphOf(graph),
      );
    });

/// The graph of `GET /workflows/:id/versions/:number` — `null` inside when it has none.
({FlowGraph? graph})? versionGraphFrom(Object? body) =>
    _readBody(body, (Map<String, Object?> json) {
      final wire.WorkflowGraph? graph = wire.WorkflowVersion.fromJson(json).graph;
      return (graph: graph == null ? null : flowGraphOf(graph));
    });
