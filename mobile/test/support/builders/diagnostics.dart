/// The backend's log and the health of the installation, built for a test (plan 18, F4).
library;

import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// One line of the log, as the app models it.
LogLine aLine(
  String cursor, {
  LogLevel level = LogLevel.info,
  String msg = 'request handled',
  String? op = 'http.response',
  String? module = 'session',
  String? traceId,
  int redacted = 0,
  bool truncated = false,
  bool unparsed = false,
  Map<String, Object?> fields = const <String, Object?>{},
  DateTime? time,
}) => LogLine(
  cursor: cursor,
  time: time ?? DateTime.utc(2026, 11, 28, 12),
  level: level,
  msg: msg,
  op: op,
  module: module,
  traceId: traceId,
  redacted: redacted,
  truncated: truncated,
  unparsed: unparsed,
  fields: fields,
);

/// A page of [cursors], with the cursors around it.
LogPage aPage(
  List<String> cursors, {
  String? prevCursor,
  String? lastCursor,
  bool disabled = false,
}) => LogPage(
  lines: <LogLine>[for (final String cursor in cursors) aLine(cursor)],
  prevCursor: prevCursor,
  lastCursor: lastCursor ?? (cursors.isEmpty ? null : cursors.last),
  disabled: disabled,
);

/// One line as the contract carries it.
Map<String, Object?> lineJson(
  String cursor, {
  String level = 'warn',
  String? traceId,
  int redacted = 0,
  String msg = 'slow answer',
}) => <String, Object?>{
  'cursor': cursor,
  'time': '2026-11-28T12:00:00.000Z',
  'level': level,
  'service': 'backend',
  'module': 'session',
  'op': 'http.response',
  'msg': msg,
  'traceId': ?traceId,
  'durationMs': 12,
  'fields': <String, Object?>{'status': 200},
  'redacted': redacted,
  'truncated': false,
  'unparsed': false,
};

/// One check of the health.
HealthItem anItem(
  String id, {
  HealthStatus status = HealthStatus.ok,
  HealthCategory category = HealthCategory.server,
  String messageKey = 'diagnostics.check.database',
  String? fixKey,
  String? reason,
  HealthEngine? engine,
  Map<String, String> params = const <String, String>{},
  Map<String, Object?>? details,
}) => HealthItem(
  id: id,
  category: category,
  status: status,
  messageKey: messageKey,
  fixKey: fixKey,
  reason: reason,
  engine: engine,
  params: params,
  details: details,
);

/// A report of [items].
HealthReport aReport(
  List<HealthItem> items, {
  String? traceId = 'trace-run',
  bool cached = false,
  DateTime? checkedAt,
}) => HealthReport(
  status: worstOf(items),
  checkedAt: checkedAt ?? DateTime.utc(2026, 11, 28, 12),
  cached: cached,
  items: items,
  traceId: traceId,
);

/// The report as the contract carries it.
Map<String, Object?> reportJson({List<Map<String, Object?>>? items}) => <String, Object?>{
  'status': 'fail',
  'checkedAt': '2026-11-28T12:00:00.000Z',
  'cached': true,
  'traceId': 'trace-run',
  'items':
      items ??
      <Map<String, Object?>>[
        <String, Object?>{
          'id': 'database',
          'category': 'database',
          'status': 'fail',
          'reason': 'HEALTH_DATABASE_UNREACHABLE',
          'messageKey': 'diagnostics.reason.databaseUnreachable',
          'params': <String, Object?>{'port': 5432},
          'fixKey': 'diagnostics.fix.databaseUnreachable',
          'durationMs': 3,
          'details': <String, Object?>{'host': 'db'},
        },
        <String, Object?>{
          'id': 'engine:claude',
          'category': 'engine',
          'engine': <String, Object?>{'id': 'claude', 'displayName': 'Claude Code'},
          'status': 'ok',
          'messageKey': 'diagnostics.check.engine',
          'params': <String, Object?>{'agent': 'Claude Code', 'version': '2.1'},
          'durationMs': 40,
        },
      ],
};
