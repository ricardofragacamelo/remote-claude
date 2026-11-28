/// Following the backend's log live (plan 18, B-37, B-39).
library;

import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';

/// Follows and stops following, and says what arrives.
class FollowLogs {
  const FollowLogs(this._follows);

  final LogFollowRepository _follows;

  Stream<LogFollowUpdate> get updates => _follows.updates;

  String? follow(LogFilter filter, {String? afterCursor}) =>
      _follows.follow(filter, afterCursor: afterCursor);

  bool unfollow(String followId) => _follows.unfollow(followId);
}
