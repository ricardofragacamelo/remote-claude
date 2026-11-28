/// The chain of one `traceId` as the trace screen draws it (plan 18, B-40, S-142) — the web's
/// `log-trace.ts`, in Dart.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// The layers a chain crosses, outside in: the edge it came by, the use cases, the database and the
/// engine — the lines `engine.*` (D-17).
enum TraceLayer { edge, application, database, engine }

/// The layer of an operation, by the first segment of its `op`.
TraceLayer layerOf(String? op) => switch ((op ?? '').split('.').first) {
  'http' || 'ws' => TraceLayer.edge,
  'db' => TraceLayer.database,
  'engine' => TraceLayer.engine,
  _ => TraceLayer.application,
};

/// One edge of I/O of the chain, with its duration.
class TraceBar extends Equatable {
  const TraceBar({required this.op, required this.layer, required this.pending, this.durationMs});

  final String op;
  final TraceLayer layer;
  final int? durationMs;

  /// No exit yet — what the chain exists to show.
  final bool pending;

  @override
  List<Object?> get props => <Object?>[op, layer, durationMs, pending];
}

/// The lines of one layer, in order.
class TraceGroup extends Equatable {
  const TraceGroup(this.layer, this.lines);

  final TraceLayer layer;
  final List<LogLine> lines;

  @override
  List<Object?> get props => <Object?>[layer, lines];
}

/// The chain, read for the screen.
class TraceChain extends Equatable {
  const TraceChain({
    required this.groups,
    required this.bars,
    required this.errors,
    required this.pending,
    required this.spanMs,
  });

  /// The chain of [trace]: the lines by layer, every pair of I/O, and how many failed or hang.
  factory TraceChain.of(LogTrace trace) {
    final List<DateTime> times = trace.lines
        .map((LogLine line) => line.time)
        .whereType<DateTime>()
        .toList(growable: false);

    return TraceChain(
      groups: <TraceGroup>[
        for (final TraceLayer layer in TraceLayer.values)
          if (trace.lines.any((LogLine line) => layerOf(line.op) == layer))
            TraceGroup(
              layer,
              trace.lines.where((LogLine line) => layerOf(line.op) == layer).toList(),
            ),
      ],
      bars: <TraceBar>[
        for (final TracePair pair in trace.pairs)
          TraceBar(
            op: pair.op,
            layer: layerOf(pair.op),
            durationMs: pair.durationMs,
            pending: pair.pending,
          ),
      ],
      errors: trace.lines.where((LogLine line) => line.level.isFailure).length,
      pending: trace.pairs.where((TracePair pair) => pair.pending).length,
      spanMs: times.length < 2 ? 0 : times.last.difference(times.first).inMilliseconds,
    );
  }

  final List<TraceGroup> groups;
  final List<TraceBar> bars;

  /// The lines at `error` or `fatal`.
  final int errors;

  /// The operations with an entry and no exit.
  final int pending;

  /// From the first line to the last.
  final int spanMs;

  /// Whether the buffer holds nothing of the trace.
  bool get isEmpty => groups.isEmpty;

  @override
  List<Object?> get props => <Object?>[groups, bars, errors, pending, spanMs];
}
