/// The filter of the logs as the address carries it (plan 18, B-38): `/logs?traceId=&level=…`.
///
/// A value the app cannot read — a level nobody knows — is left out, and the screen opens with the
/// rest (D-60): an error that links to its trace must never land on a screen that refuses to open.
library;

import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// The filter of [query].
LogFilter logFilterFromQuery(Map<String, String> query) => const LogFilter().copyWith(
  level: LogLevel.fromWire(query['level']),
  levels: (query['levels'] ?? '')
      .split(',')
      .map(LogLevel.fromWire)
      .whereType<LogLevel>()
      .toList(growable: false),
  module: query['module'],
  op: query['op'],
  traceId: query['traceId'],
  sessionId: query['sessionId'],
  userId: query['userId'],
  q: query['q'],
);
