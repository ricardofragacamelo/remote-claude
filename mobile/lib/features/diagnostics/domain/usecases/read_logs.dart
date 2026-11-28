/// Reading — and, for an operator, steering — the backend's log (plan 18, B-37, B-40).
library;

import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';

/// The routes of the log, as the screens ask them.
class ReadLogs {
  const ReadLogs(this._logs);

  final LogsRepository _logs;

  Future<LogCapabilities> capabilities() => _logs.capabilities();

  Future<LogPage> page(LogFilter filter, {String? before, String? after}) =>
      _logs.page(filter, before: before, after: after);

  /// The facets of [filter] without its module and operation, so a selector keeps offering the
  /// values it chooses among (D-35).
  Future<LogFacets> facets(LogFilter filter) => _logs.facets(filter.forFacets);

  Future<LogTrace> trace(String traceId) => _logs.trace(traceId);

  Future<BackendLevel> level() => _logs.level();

  Future<BackendLevel> setLevel(LogLevel level) => _logs.setLevel(level);

  Future<BackendLevel> revertLevel() => _logs.revertLevel();

  Future<ExportedLog> export(LogFilter filter) => _logs.export(filter);
}
