/// The flow, drawn natively (plan 36, B-28; D-16): inside an `InteractiveViewer` — pinch and drag
/// within limits, and "fit" back to the whole (S-138) —, the edges painted along their bends and each
/// node a widget placed where the backend put it, in absolute pixels of the canvas (D-23, S-137). A
/// closed group hides the nodes inside it. The legend opens from a button (S-139).
library;

import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_legend.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_node_box.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_painter.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The least the flow is zoomed out to — a large flow still fits a phone.
const double flowMinScale = 0.1;

/// The most it is zoomed in to.
const double flowMaxScale = 2.5;

/// The room left around the whole flow when it is fitted.
const double _fitMargin = Tokens.spaceMd;

/// How far the drawing can be dragged past its edges, at the least.
const double _panMargin = 240;

/// The scale that shows the whole drawing of [width] × [height] in [viewport] — never zoomed in past
/// its own size, never out past [flowMinScale].
double _fitScaleOf(Size viewport, double width, double height) => math
    .min(
      (viewport.width - 2 * _fitMargin) / math.max(width, 1),
      (viewport.height - 2 * _fitMargin) / math.max(height, 1),
    )
    .clamp(flowMinScale, 1.0);

/// The transform that shows the whole drawing of [width] × [height] in [viewport], centred.
Matrix4 fitOf(Size viewport, double width, double height) {
  final double scale = _fitScaleOf(viewport, width, height);
  final double dx = math.max((viewport.width - width * scale) / 2, 0);
  final double dy = math.max((viewport.height - height * scale) / 2, 0);
  // Every axis scaled, as the viewer's own gestures do: it reads the scale off the largest one.
  return Matrix4.identity()
    ..translateByDouble(dx, dy, 0, 1)
    ..scaleByDouble(scale, scale, scale, 1);
}

/// How far past its edges the drawing can be dragged: enough that zooming out reaches the whole of
/// it — the viewer never zooms out past what its boundary covers —, and never less than a margin.
EdgeInsets boundaryOf(Size viewport, double width, double height) {
  final double scale = _fitScaleOf(viewport, width, height);
  return EdgeInsets.symmetric(
    horizontal: math.max(_panMargin, (viewport.width / scale - width) / 2),
    vertical: math.max(_panMargin, (viewport.height / scale - height) / 2),
  );
}

/// The canvas of [graph], with the states of [run] when it is a run's.
class FlowCanvas extends StatefulWidget {
  const FlowCanvas({required this.graph, super.key, this.run, this.highlight, this.onNode});

  final FlowGraph graph;
  final RunFlow? run;

  /// The node drawn in relief, when one was asked.
  final String? highlight;

  /// What a tap on a node does; `null` leaves the nodes untappable.
  final ValueChanged<FlowNode>? onNode;

  @override
  State<FlowCanvas> createState() => _FlowCanvasState();
}

class _FlowCanvasState extends State<FlowCanvas> {
  TransformationController? _transform;
  Size _viewport = Size.zero;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final FlowGraph shown = widget.graph.visible;

    return LayoutBuilder(
      builder: (BuildContext context, BoxConstraints constraints) {
        _viewport = constraints.biggest;
        final TransformationController transform = _transform ??= TransformationController(
          fitOf(_viewport, shown.width, shown.height),
        );
        return Stack(
          children: <Widget>[
            Positioned.fill(
              child: InteractiveViewer(
                transformationController: transform,
                constrained: false,
                minScale: flowMinScale,
                maxScale: flowMaxScale,
                boundaryMargin: boundaryOf(_viewport, shown.width, shown.height),
                child: _Drawing(graph: shown, canvas: widget),
              ),
            ),
            PositionedDirectional(
              top: Tokens.spaceSm,
              end: Tokens.spaceSm,
              child: Column(
                spacing: Tokens.spaceSm,
                children: <Widget>[
                  IconButton.filledTonal(
                    tooltip: l10n.workflowFlowFit,
                    icon: const Icon(Icons.fit_screen),
                    onPressed: () => transform.value = fitOf(_viewport, shown.width, shown.height),
                  ),
                  IconButton.filledTonal(
                    tooltip: l10n.workflowFlowLegend,
                    icon: const Icon(Icons.info_outline),
                    onPressed: () => openFlowLegend(context, withStates: widget.run != null),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }

  @override
  void dispose() {
    _transform?.dispose();
    super.dispose();
  }
}

/// The drawing itself, at its own size: the frames of the open groups behind, the edges over them,
/// and the nodes on top.
class _Drawing extends StatelessWidget {
  const _Drawing({required this.graph, required this.canvas});

  final FlowGraph graph;
  final FlowCanvas canvas;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Set<String> open = <String>{
      for (final FlowGroup group in graph.groups)
        if (!group.collapsed) group.id,
    };
    // The outer frames first, so an inner one is drawn over the one around it.
    final List<FlowNode> frames = <FlowNode>[
      for (final FlowNode node in graph.nodes)
        if (open.contains(node.id)) node,
    ]..sort((FlowNode a, FlowNode b) => _area(b).compareTo(_area(a)));

    return SizedBox(
      width: graph.width,
      height: graph.height,
      child: Stack(
        children: <Widget>[
          for (final FlowNode frame in frames) _placed(frame),
          Positioned.fill(
            child: CustomPaint(
              painter: FlowPainter(
                edges: graph.edges,
                scheme: Theme.of(context).colorScheme,
                labelStyle: Theme.of(context).textTheme.labelSmall ?? const TextStyle(),
                labels: <String, String>{
                  for (final FlowEdge edge in graph.edges)
                    if (edgeLabel(l10n, edge) case final String label) edge.id: label,
                },
                walked: canvas.run?.walked ?? const <String, int>{},
              ),
            ),
          ),
          for (final FlowNode node in graph.nodes)
            if (!open.contains(node.id)) _placed(node),
        ],
      ),
    );
  }

  double _area(FlowNode node) => node.box.width * node.box.height;

  Widget _placed(FlowNode node) {
    final ValueChanged<FlowNode>? onNode = canvas.onNode;
    return Positioned(
      key: ValueKey<String>('flow-node-${node.id}'),
      left: node.box.x,
      top: node.box.y,
      width: node.box.width,
      height: node.box.height,
      child: FlowNodeBox(
        node: node,
        run: canvas.run?.stateOf(node.id),
        inside: _closed(node) ? graph.childrenOf(node.id) : 0,
        highlighted: canvas.highlight == node.id,
        onTap: onNode == null ? null : () => onNode(node),
      ),
    );
  }

  bool _closed(FlowNode node) =>
      graph.groups.any((FlowGroup group) => group.id == node.id && group.collapsed);
}
