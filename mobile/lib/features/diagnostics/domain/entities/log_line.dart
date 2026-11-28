/// The backend's own log, as the app's own model (plan 18, B-37).
///
/// Pure Dart. The generated DTOs of the contract stop in `data/`; above it the screens work with
/// these. A line is what the backend served — already through the redaction by shape — and nothing
/// here ever tries to undo a `[REDACTED]` (S-136).
library;

import 'package:equatable/equatable.dart';

/// The levels of the backend's log, lowest first.
enum LogLevel {
  trace,
  debug,
  info,
  warn,
  error,
  fatal;

  /// The level named [wire], or `null` for a word this build does not know.
  static LogLevel? fromWire(String? wire) {
    for (final LogLevel level in LogLevel.values) {
      if (level.name == wire) {
        return level;
      }
    }
    return null;
  }

  /// The highest two — the lines a chain highlights.
  bool get isFailure => this == LogLevel.error || this == LogLevel.fatal;
}

/// One line of the backend's log.
class LogLine extends Equatable {
  const LogLine({
    required this.cursor,
    required this.time,
    required this.level,
    required this.msg,
    this.module,
    this.op,
    this.traceId,
    this.sessionId,
    this.userId,
    this.durationMs,
    this.fields = const <String, Object?>{},
    this.redacted = 0,
    this.truncated = false,
    this.unparsed = false,
  });

  /// Opaque: where the line is in the buffer. Each line is drawn once, by it.
  final String cursor;

  /// As the line was written, in UTC — `null` when the backend wrote a time nobody can read.
  final DateTime? time;
  final LogLevel level;
  final String msg;
  final String? module;
  final String? op;
  final String? traceId;
  final String? sessionId;
  final String? userId;
  final int? durationMs;

  /// Every other field, as written after the redaction.
  final Map<String, Object?> fields;

  /// How many `[REDACTED]` marks the line carries — never what they replaced.
  final int redacted;

  /// Longer than the buffer keeps per line, and cut.
  final bool truncated;

  /// Not JSON: the raw text is [msg].
  final bool unparsed;

  /// The line as one object — what "copy the line" copies and the tree shows.
  Map<String, Object?> toJson() => <String, Object?>{
    'cursor': cursor,
    'time': time?.toUtc().toIso8601String(),
    'level': level.name,
    'module': ?module,
    'op': ?op,
    'msg': msg,
    'traceId': ?traceId,
    'sessionId': ?sessionId,
    'userId': ?userId,
    'durationMs': ?durationMs,
    'fields': fields,
    'redacted': redacted,
    'truncated': truncated,
    'unparsed': unparsed,
  };

  @override
  List<Object?> get props => <Object?>[cursor, time, level, msg, op, fields, redacted];
}

/// Which lines a view wants — the same for the page, the facets, the export and the follow, so the
/// four never disagree about which lines a view means (B-16). Every field narrows; `null` does not.
class LogFilter extends Equatable {
  const LogFilter({
    this.level,
    this.levels = const <LogLevel>[],
    this.module,
    this.op,
    this.traceId,
    this.sessionId,
    this.userId,
    this.q,
    this.from,
  });

  /// The lowest level kept.
  final LogLevel? level;

  /// Exactly these levels; empty is every one.
  final List<LogLevel> levels;
  final String? module;

  /// An operation, or a prefix of one ending in `.`.
  final String? op;
  final String? traceId;
  final String? sessionId;
  final String? userId;

  /// Literal terms, space-separated; `!term` leaves the lines with it out (D-05).
  final String? q;

  /// The period's start — a shortcut measured back from the moment it was chosen.
  final DateTime? from;

  /// Whether nothing narrows.
  bool get isEmpty => this == const LogFilter();

  /// The same filter without module and operation — what the facets are asked with, so a selector
  /// keeps offering the values it is choosing among (D-35).
  LogFilter get forFacets => LogFilter(
    level: level,
    levels: levels,
    traceId: traceId,
    sessionId: sessionId,
    userId: userId,
    q: q,
    from: from,
  );

  /// This filter with the fields of [change] that it names replaced — an empty text takes one out.
  LogFilter copyWith({
    Object? level = _same,
    List<LogLevel>? levels,
    Object? module = _same,
    Object? op = _same,
    Object? traceId = _same,
    Object? sessionId = _same,
    Object? userId = _same,
    Object? q = _same,
    Object? from = _same,
  }) => LogFilter(
    level: identical(level, _same) ? this.level : level as LogLevel?,
    levels: levels ?? this.levels,
    module: _text(module, this.module),
    op: _text(op, this.op),
    traceId: _text(traceId, this.traceId),
    sessionId: _text(sessionId, this.sessionId),
    userId: _text(userId, this.userId),
    q: _text(q, this.q),
    from: identical(from, _same) ? this.from : from as DateTime?,
  );

  @override
  List<Object?> get props => <Object?>[
    level,
    levels,
    module,
    op,
    traceId,
    sessionId,
    userId,
    q,
    from,
  ];
}

/// What [LogFilter.copyWith] leaves as it was.
const Object _same = Object();

String? _text(Object? given, String? before) {
  if (identical(given, _same)) {
    return before;
  }
  final String? text = (given as String?)?.trim();
  return text == null || text.isEmpty ? null : text;
}

/// One page of the log, oldest first.
class LogPage extends Equatable {
  const LogPage({
    required this.lines,
    this.prevCursor,
    this.nextCursor,
    this.lastCursor,
    this.gap = 0,
    this.reset = false,
    this.disabled = false,
  });

  final List<LogLine> lines;

  /// Back as `before` for the lines before; `null` at the oldest held.
  final String? prevCursor;

  /// Back as `after` for the lines after; `null` at the newest.
  final String? nextCursor;

  /// The newest line of the buffer, whatever the filter — where a follow starts.
  final String? lastCursor;
  final int gap;
  final bool reset;

  /// The buffer is switched off in this installation.
  final bool disabled;

  @override
  List<Object?> get props => <Object?>[lines, prevCursor, nextCursor, lastCursor, disabled];
}

/// One value of a selector, with how many lines carry it.
class LogFacet extends Equatable {
  const LogFacet(this.value, this.count);

  final String value;
  final int count;

  @override
  List<Object?> get props => <Object?>[value, count];
}

/// What the selectors offer, for the filter of a view.
class LogFacets extends Equatable {
  const LogFacets({
    this.modules = const <LogFacet>[],
    this.ops = const <LogFacet>[],
    this.levels = const <LogFacet>[],
  });

  final List<LogFacet> modules;
  final List<LogFacet> ops;
  final List<LogFacet> levels;

  @override
  List<Object?> get props => <Object?>[modules, ops, levels];
}

/// One edge of I/O of a chain, its entry matched to its exit.
class TracePair extends Equatable {
  const TracePair({
    required this.op,
    required this.startCursor,
    required this.pending,
    this.endCursor,
    this.durationMs,
  });

  final String op;
  final String startCursor;
  final String? endCursor;
  final int? durationMs;

  /// An entry with no exit: hanging, or still running.
  final bool pending;

  @override
  List<Object?> get props => <Object?>[op, startCursor, endCursor, durationMs, pending];
}

/// Every line the buffer holds of one trace.
class LogTrace extends Equatable {
  const LogTrace({required this.traceId, required this.lines, required this.pairs});

  final String traceId;
  final List<LogLine> lines;
  final List<TracePair> pairs;

  @override
  List<Object?> get props => <Object?>[traceId, lines, pairs];
}

/// The backend's level in execution (D-06): no deadline, back on a restart.
class BackendLevel extends Equatable {
  const BackendLevel({
    required this.current,
    required this.configured,
    this.elevatedSince,
    this.changedBy,
  });

  final LogLevel current;

  /// `LOG_LEVEL` — what the process was born with.
  final LogLevel configured;
  final DateTime? elevatedSince;
  final String? changedBy;

  /// Other than the configured one — what the permanent notice is about.
  bool get isChanged => current != configured;

  @override
  List<Object?> get props => <Object?>[current, configured, elevatedSince, changedBy];
}

/// What the buffer of lines holds.
class LogBuffer extends Equatable {
  const LogBuffer({
    required this.enabled,
    required this.startedAt,
    required this.evicted,
    this.oldestAt,
  });

  final bool enabled;

  /// When this run of the backend — and the buffer — started.
  final DateTime? startedAt;

  /// Lines that left for lack of room.
  final int evicted;
  final DateTime? oldestAt;

  @override
  List<Object?> get props => <Object?>[enabled, startedAt, evicted, oldestAt];
}

/// Whether this person operates the installation — and, for an operator, the level and the buffer.
class LogCapabilities extends Equatable {
  const LogCapabilities({
    required this.operator,
    required this.operatorsConfigured,
    this.level,
    this.buffer,
  });

  final bool operator;

  /// Somebody is declared at all (`RC_OPERATOR_SUBS` not empty).
  final bool operatorsConfigured;
  final BackendLevel? level;
  final LogBuffer? buffer;

  @override
  List<Object?> get props => <Object?>[operator, operatorsConfigured, level, buffer];
}
