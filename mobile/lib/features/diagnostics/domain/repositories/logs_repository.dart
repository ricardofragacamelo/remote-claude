/// What reading the backend's log needs from the outside world (plan 18, B-37).
library;

import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// A file the export became, in a temporary of the app.
class ExportedLog {
  const ExportedLog({required this.path, required this.name});

  final String path;

  /// The name it is shared with — `.jsonl`.
  final String name;
}

/// The routes of the log over HTTP — every one but the capabilities is an operator's only.
abstract interface class LogsRepository {
  /// Whether this person operates the installation; the one route open to everybody.
  Future<LogCapabilities> capabilities();

  /// One page, oldest first: the newest lines, or those on one side of a cursor.
  Future<LogPage> page(LogFilter filter, {String? before, String? after});

  /// The modules, operations and levels of [filter]'s lines, each with a count.
  Future<LogFacets> facets(LogFilter filter);

  /// Every line the buffer holds of [traceId] — an empty chain for an unknown one.
  Future<LogTrace> trace(String traceId);

  /// The backend's level in execution.
  Future<BackendLevel> level();

  /// The backend at [level], with no deadline (D-06).
  Future<BackendLevel> setLevel(LogLevel level);

  /// The backend back at `LOG_LEVEL`.
  Future<BackendLevel> revertLevel();

  /// [filter]'s lines as a file of JSON lines — the export the backend writes to the trail (D-07).
  Future<ExportedLog> export(LogFilter filter);
}

/// Following the log live, over the one socket.
abstract interface class LogFollowRepository {
  /// Everything that happens to any follow of this connection — each update names its own.
  Stream<LogFollowUpdate> get updates;

  /// Follows [filter] from after [afterCursor]. Answers the id the command left with, or `null`
  /// when the socket is not ready and nothing left.
  String? follow(LogFilter filter, {String? afterCursor});

  /// Stops following [followId]. Idempotent on the server.
  bool unfollow(String followId);
}
