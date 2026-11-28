/// Where the lines of a trace are, for whoever may read them (plan 18, B-40, D-54).
///
/// The common error state lives in `core/`, which never imports a feature; whether the person
/// operates the installation is the `diagnostics` feature's to know. So the feature puts the way to
/// the lines above every screen — only for an operator — and the error state reads it from its
/// context, the way it reads the names of the engines (`AgentNamesScope`). Without it, a trace is
/// only copied.
library;

import 'package:flutter/widgets.dart';

/// The address of the lines of a trace, by its id.
typedef TraceDestination = String Function(String traceId);

/// Puts [destination] above [child] — `null` for somebody who does not operate.
class TraceLinkScope extends InheritedWidget {
  const TraceLinkScope({required this.destination, required super.child, super.key});

  final TraceDestination? destination;

  /// The way to a trace's lines above [context], or `null` when there is none.
  static TraceDestination? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<TraceLinkScope>()?.destination;

  @override
  bool updateShouldNotify(TraceLinkScope oldWidget) =>
      (destination == null) != (oldWidget.destination == null);
}
