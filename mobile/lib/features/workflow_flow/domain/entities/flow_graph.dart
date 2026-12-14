/// A workflow as a graph to draw (plan 36, B-27; ADR-029), as the app keeps it: the nodes, the edges
/// and the groups the backend projected and placed — in absolute pixels of the canvas (D-23), so the
/// app draws them where they are, adding nothing.
///
/// Named apart from the contract's `WorkflowGraph`: the wire stops at the mapper. Pure Dart.
library;

import 'package:equatable/equatable.dart';

/// What a node is drawn as — a closed set the contract fixes, never an action's name (D-17). One
/// this build does not know is drawn as a plain [step].
enum NodeKind {
  trigger,
  session,
  human,
  notify,
  wait,
  check,
  run,
  answer,
  group,
  end,
  fail,
  missing,
  step,
}

/// The kind [name] stands for — [NodeKind.step] for one this build does not know.
NodeKind nodeKindNamed(String name) =>
    NodeKind.values.firstWhere((NodeKind each) => each.name == name, orElse: () => NodeKind.step);

/// Why a step goes where an edge leads. `else` is a word Dart keeps for itself: [otherwise].
enum EdgeKind {
  next('next'),
  branch('branch'),
  otherwise('else'),
  loopBack('loopBack'),
  error('error'),
  exhausted('exhausted');

  const EdgeKind(this.wire);

  /// The word of the contract.
  final String wire;
}

/// The kind [name] stands for — [EdgeKind.next] for one this build does not know.
EdgeKind edgeKindNamed(String name) =>
    EdgeKind.values.firstWhere((EdgeKind each) => each.wire == name, orElse: () => EdgeKind.next);

/// A point of the canvas.
class FlowPoint extends Equatable {
  const FlowPoint(this.x, this.y);

  final double x;
  final double y;

  @override
  List<Object?> get props => <Object?>[x, y];
}

/// Where a node is drawn: its box, in pixels of the canvas.
class FlowBox extends Equatable {
  const FlowBox({required this.x, required this.y, required this.width, required this.height});

  final double x;
  final double y;
  final double width;
  final double height;

  @override
  List<Object?> get props => <Object?>[x, y, width, height];
}

/// One node: a step by its name, or a reserved one (the trigger, the end, a failure, a ghost).
class FlowNode extends Equatable {
  const FlowNode({
    required this.id,
    required this.name,
    required this.kind,
    required this.box,
    this.group,
    this.errors = 0,
    this.unreachable = false,
  });

  final String id;

  /// Empty for a reserved node — its kind names it.
  final String name;
  final NodeKind kind;
  final FlowBox box;

  /// The group it is inside; `null` at the top.
  final String? group;

  /// How many errors of the validation belong to it.
  final int errors;

  /// No run can reach it.
  final bool unreachable;

  @override
  List<Object?> get props => <Object?>[id, name, kind, box, group, errors, unreachable];
}

/// One edge, drawn along [points] from its start to its end.
class FlowEdge extends Equatable {
  const FlowEdge({
    required this.id,
    required this.from,
    required this.to,
    required this.kind,
    this.points = const <FlowPoint>[],
    this.condition,
    this.maxVisits,
  });

  final String id;
  final String from;
  final String to;
  final EdgeKind kind;
  final List<FlowPoint> points;

  /// The `when` of a branch, written with symbols — the same in every language (D-19).
  final String? condition;

  /// The visits a loop back allows.
  final int? maxVisits;

  @override
  List<Object?> get props => <Object?>[id, from, to, kind, points, condition, maxVisits];
}

/// A group and the nodes inside it; a closed one hides them (D-07).
class FlowGroup extends Equatable {
  const FlowGroup({required this.id, required this.children, this.collapsed = false});

  final String id;
  final List<String> children;
  final bool collapsed;

  @override
  List<Object?> get props => <Object?>[id, children, collapsed];
}

/// The whole drawing.
class FlowGraph extends Equatable {
  const FlowGraph({
    required this.nodes,
    required this.edges,
    required this.width,
    required this.height,
    this.groups = const <FlowGroup>[],
  });

  final List<FlowNode> nodes;
  final List<FlowEdge> edges;
  final List<FlowGroup> groups;

  /// The size of the whole drawing.
  final double width;
  final double height;

  /// The node [id], or `null`.
  FlowNode? node(String id) {
    for (final FlowNode each in nodes) {
      if (each.id == id) {
        return each;
      }
    }
    return null;
  }

  /// What is drawn: the nodes inside a closed group — at any depth — left out, and every edge that
  /// touches one of them. An edge to a node the graph does not have is never drawn into the void.
  FlowGraph get visible {
    final Set<String> closed = <String>{
      for (final FlowGroup group in groups)
        if (group.collapsed) group.id,
    };
    final Map<String, String?> parents = <String, String?>{
      for (final FlowNode each in nodes) each.id: each.group,
    };
    bool hidden(String id) {
      for (String? up = parents[id]; up != null; up = parents[up]) {
        if (closed.contains(up)) {
          return true;
        }
      }
      return false;
    }

    final List<FlowNode> shown = <FlowNode>[
      for (final FlowNode each in nodes)
        if (!hidden(each.id)) each,
    ];
    final Set<String> ids = <String>{for (final FlowNode each in shown) each.id};
    return FlowGraph(
      nodes: shown,
      edges: <FlowEdge>[
        for (final FlowEdge edge in edges)
          if (ids.contains(edge.from) && ids.contains(edge.to)) edge,
      ],
      groups: groups,
      width: width,
      height: height,
    );
  }

  /// How many nodes [group] holds.
  int childrenOf(String group) {
    for (final FlowGroup each in groups) {
      if (each.id == group) {
        return each.children.length;
      }
    }
    return 0;
  }

  @override
  List<Object?> get props => <Object?>[nodes, edges, groups, width, height];
}
