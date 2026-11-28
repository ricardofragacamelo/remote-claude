/// The edge of the socket that follows the backend's log (plan 18, B-37, D-04).
///
/// It sends `diag.logs.follow` and `diag.logs.unfollow`, and turns `diag.logs.following`,
/// `diag.logs.appended`, `diag.logs.reset` and the refusals into [LogFollowUpdate]s — and nothing
/// else. None of these frames names a session, so they reach the observers of the socket, never a
/// session's subscriber: their `seq` belongs to the `followId` and never touches the resume point of
/// any session (S-131). A frame of no follow of this screen is dropped by the controller, which knows
/// whose follows are whose.
library;

import 'dart:async';

import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/diagnostics/data/mappers/diagnostics_mapper.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';

/// The type prefix of every frame of the log's follow.
const String logStreamPrefix = 'diag.logs.';

/// Reads and writes the frames of the log's follow.
class LogFollowWsDataSource {
  LogFollowWsDataSource(this._client, {this._logger}) {
    _cancelObserve = _client.observe(_onFrame);
  }

  final WsClient _client;

  /// Says, in `debug`, what of each frame was read — how many lines, never what they say (R-02).
  final AppLogger? _logger;

  final StreamController<LogFollowUpdate> _updates = StreamController<LogFollowUpdate>.broadcast();

  late final void Function() _cancelObserve;

  /// Every update of every follow of this connection.
  Stream<LogFollowUpdate> get updates => _updates.stream;

  /// Sends `diag.logs.follow`. Answers the id it left with, or `null` when nothing left.
  String? follow(LogFilter filter, {String? afterCursor}) {
    final String? commandId = _client.send(wire.diagLogsFollowType, <String, Object?>{
      'filter': followFilter(filter),
      'afterCursor': ?afterCursor,
    });

    _logger?.debug(
      'log follow sent',
      op: LogOp.diagnosticsLogFollow,
      fields: <String, Object?>{'afterCursor': afterCursor, 'sent': commandId != null},
    );

    return commandId;
  }

  /// Sends `diag.logs.unfollow`. Answers whether it left.
  bool unfollow(String followId) {
    final bool sent = _client.command(wire.diagLogsUnfollowType, <String, Object?>{
      'followId': followId,
    });
    _logger?.debug(
      'log unfollow sent',
      op: LogOp.diagnosticsLogFollow,
      fields: <String, Object?>{'sent': sent, 'followId': followId},
    );
    return sent;
  }

  /// Stops observing the socket, then closes the stream of updates.
  Future<void> dispose() {
    _cancelObserve();
    return _updates.close();
  }

  /// A frame of the log's follow, or an `error` that may answer one: read, said in `debug` — ids
  /// and counts, never a line — and handed on. Anything else is not this edge's.
  void _onFrame(wire.Envelope frame) {
    final bool log = frame.type.startsWith(logStreamPrefix);
    final LogFollowUpdate? update = log || frame.kind == wire.errorKind
        ? logFollowUpdateFrom(frame)
        : null;

    if (update == null || _updates.isClosed) {
      return;
    }
    if (log) {
      _logger?.debug(
        'log follow frame received',
        op: LogOp.diagnosticsLogFollow,
        fields: followLogFieldsOf(update),
      );
    }
    _updates.add(update);
  }
}
