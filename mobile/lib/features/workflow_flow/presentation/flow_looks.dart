/// How the flow looks (plan 36, B-28; D-15): a shape and an icon per kind of node, a colour and an
/// icon per state — always beside its word —, and a stroke per kind of edge. Colours come from the
/// `ColorScheme`, so the light and the dark themes of Material 3 both hold (S-140).
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';

/// The outline a node is drawn with.
enum NodeShape { pill, box, diamond, round, frame, ghost }

/// The icon and the shape of a node's [kind] — the same ones the web draws.
({IconData icon, NodeShape shape}) kindLook(NodeKind kind) => switch (kind) {
  NodeKind.trigger => (icon: Icons.play_arrow, shape: NodeShape.pill),
  NodeKind.session => (icon: Icons.smart_toy_outlined, shape: NodeShape.box),
  NodeKind.human => (icon: Icons.person_outline, shape: NodeShape.diamond),
  NodeKind.notify => (icon: Icons.notifications_none, shape: NodeShape.box),
  NodeKind.wait => (icon: Icons.hourglass_empty, shape: NodeShape.box),
  NodeKind.check => (icon: Icons.checklist, shape: NodeShape.box),
  NodeKind.run => (icon: Icons.account_tree_outlined, shape: NodeShape.box),
  NodeKind.answer => (icon: Icons.reply, shape: NodeShape.box),
  NodeKind.group => (icon: Icons.layers_outlined, shape: NodeShape.frame),
  NodeKind.end => (icon: Icons.flag_outlined, shape: NodeShape.round),
  NodeKind.fail => (icon: Icons.dangerous_outlined, shape: NodeShape.round),
  NodeKind.missing => (icon: Icons.help_outline, shape: NodeShape.ghost),
  NodeKind.step => (icon: Icons.crop_square, shape: NodeShape.box),
};

/// The border of [shape], for a node of [size] drawn with [side].
OutlinedBorder borderOf(NodeShape shape, Size size, BorderSide side) => switch (shape) {
  NodeShape.pill => StadiumBorder(side: side),
  NodeShape.diamond => BeveledRectangleBorder(
    side: side,
    borderRadius: BorderRadius.circular(size.shortestSide / 2),
  ),
  NodeShape.round => CircleBorder(side: side, eccentricity: 1),
  NodeShape.frame => RoundedRectangleBorder(side: side, borderRadius: BorderRadius.circular(16)),
  NodeShape.box ||
  NodeShape.ghost => RoundedRectangleBorder(side: side, borderRadius: BorderRadius.circular(8)),
};

/// The icon and the colour of a [state] — never shown without its word (D-15).
({IconData icon, Color color}) stateLook(NodeState state, ColorScheme scheme) => switch (state) {
  NodeState.done => (icon: Icons.check_circle_outline, color: scheme.primary),
  NodeState.running => (icon: Icons.play_circle_outline, color: scheme.tertiary),
  NodeState.waiting => (icon: Icons.front_hand_outlined, color: scheme.secondary),
  NodeState.failed => (icon: Icons.cancel_outlined, color: scheme.error),
  NodeState.skipped => (icon: Icons.block, color: scheme.outline),
  NodeState.notRun => (icon: Icons.radio_button_unchecked, color: scheme.outlineVariant),
};

/// How an edge is stroked: its colour, its width, and its dashes — `null` for a solid line.
typedef EdgeStroke = ({Color color, double width, List<double>? dashes});

/// The stroke of an edge of [kind]: `else` dashed, the loop back dotted in its own colour, an error
/// or an exhaustion in the alert colour; thicker where the run went through it.
EdgeStroke edgeStroke(EdgeKind kind, ColorScheme scheme, {bool walked = false}) {
  final double width = walked ? 3 : 1.5;
  return switch (kind) {
    EdgeKind.next => (color: scheme.onSurfaceVariant, width: width, dashes: null),
    EdgeKind.branch => (color: scheme.primary, width: width, dashes: null),
    EdgeKind.otherwise => (color: scheme.onSurfaceVariant, width: width, dashes: <double>[8, 5]),
    EdgeKind.loopBack => (color: scheme.tertiary, width: width, dashes: <double>[2, 4]),
    EdgeKind.error => (color: scheme.error, width: width, dashes: null),
    EdgeKind.exhausted => (color: scheme.error, width: width, dashes: <double>[8, 5]),
  };
}
