/// The edges of the flow, painted along the bends the backend's layout gave them (plan 36, B-28;
/// D-16) — with an arrow at their end and, for the kinds that are not the plain `next`, their word.
library;

import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_looks.dart';

/// The polyline through [points].
Path polylineOf(List<FlowPoint> points) {
  final Path path = Path()..moveTo(points.first.x, points.first.y);
  for (final FlowPoint point in points.skip(1)) {
    path.lineTo(point.x, point.y);
  }
  return path;
}

/// [source] cut into dashes: [pattern] alternates a length drawn and a length skipped.
Path dashedOf(Path source, List<double> pattern) {
  final Path dashed = Path();
  for (final PathMetric metric in source.computeMetrics()) {
    double distance = 0;
    int index = 0;
    while (distance < metric.length) {
      final double length = pattern[index % pattern.length];
      if (index.isEven) {
        dashed.addPath(metric.extractPath(distance, distance + length), Offset.zero);
      }
      distance += length;
      index += 1;
    }
  }
  return dashed;
}

/// Where a label of an edge through [points] sits: the middle of its middle segment.
Offset labelSpotOf(List<FlowPoint> points) {
  final int at = (points.length - 1) ~/ 2;
  final FlowPoint a = points[at];
  final FlowPoint b = points[at + 1];
  return Offset((a.x + b.x) / 2, (a.y + b.y) / 2);
}

/// Paints [edges].
class FlowPainter extends CustomPainter {
  const FlowPainter({
    required this.edges,
    required this.scheme,
    required this.labelStyle,
    this.labels = const <String, String>{},
    this.walked = const <String, int>{},
  });

  final List<FlowEdge> edges;
  final ColorScheme scheme;

  /// The text each edge carries, by its id.
  final Map<String, String> labels;

  /// How many times the run went through each edge, by its id — drawn thicker.
  final Map<String, int> walked;
  final TextStyle labelStyle;

  @override
  void paint(Canvas canvas, Size size) {
    for (final FlowEdge edge in edges) {
      if (edge.points.length >= 2) {
        _edge(canvas, edge);
      }
    }
  }

  void _edge(Canvas canvas, FlowEdge edge) {
    final EdgeStroke stroke = edgeStroke(edge.kind, scheme, walked: (walked[edge.id] ?? 0) > 0);
    final Paint line = Paint()
      ..color = stroke.color
      ..strokeWidth = stroke.width
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    final Path path = polylineOf(edge.points);
    final List<double>? dashes = stroke.dashes;
    canvas.drawPath(dashes == null ? path : dashedOf(path, dashes), line);
    _arrow(canvas, edge.points, stroke.color);
    final String? label = labels[edge.id];
    if (label != null) {
      _label(canvas, labelSpotOf(edge.points), label);
    }
  }

  void _arrow(Canvas canvas, List<FlowPoint> points, Color color) {
    final FlowPoint tip = points.last;
    final FlowPoint from = points[points.length - 2];
    final double angle = math.atan2(tip.y - from.y, tip.x - from.x);
    const double length = 9;
    const double spread = 0.45;
    final Path head = Path()
      ..moveTo(tip.x, tip.y)
      ..lineTo(tip.x - length * math.cos(angle - spread), tip.y - length * math.sin(angle - spread))
      ..lineTo(tip.x - length * math.cos(angle + spread), tip.y - length * math.sin(angle + spread))
      ..close();
    canvas.drawPath(head, Paint()..color = color);
  }

  void _label(Canvas canvas, Offset spot, String text) {
    final TextPainter painter = TextPainter(
      text: TextSpan(text: text, style: labelStyle),
      textDirection: TextDirection.ltr,
      maxLines: 1,
      ellipsis: '…',
    )..layout(maxWidth: 180);
    final Offset corner = spot - Offset(painter.width / 2, painter.height / 2);
    final Rect back = (corner & painter.size).inflate(3);
    canvas.drawRRect(
      RRect.fromRectAndRadius(back, const Radius.circular(4)),
      Paint()..color = scheme.surface,
    );
    painter
      ..paint(canvas, corner)
      ..dispose();
  }

  @override
  bool shouldRepaint(FlowPainter oldDelegate) =>
      !listEquals(oldDelegate.edges, edges) ||
      oldDelegate.scheme != scheme ||
      oldDelegate.labelStyle != labelStyle ||
      !mapEquals(oldDelegate.labels, labels) ||
      !mapEquals(oldDelegate.walked, walked);
}
