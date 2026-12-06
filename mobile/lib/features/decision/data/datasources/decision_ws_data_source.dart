/// The edge of the socket that follows the decision box (plan 31, B-16, D-03).
///
/// It sends `decision.follow` and `decision.unfollow`, and turns `decision.following` and the three
/// `decision.*` events into [DecisionFeedUpdate]s — and nothing else. None of these frames names a
/// session, so they reach the observers of the socket; their `seq` belongs to the `followId`.
library;

import 'dart:async';

import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/decision/data/mappers/decision_mapper.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';

/// Reads and writes the frames of the box's follow.
class DecisionWsDataSource implements DecisionFeed {
  DecisionWsDataSource(this._client, {this._logger}) {
    _cancelObserve = _client.observe(_onFrame);
  }

  final WsClient _client;
  final AppLogger? _logger;

  final StreamController<DecisionFeedUpdate> _updates =
      StreamController<DecisionFeedUpdate>.broadcast();

  late final void Function() _cancelObserve;

  /// Every update of every follow of the box on this connection.
  @override
  Stream<DecisionFeedUpdate> get updates => _updates.stream;

  /// Whether the socket is ready, as it changes.
  @override
  Stream<bool> get readiness =>
      _client.statuses.map((ConnectionStatus status) => status == ConnectionStatus.ready);

  /// Sends `decision.follow`. Answers the id it left with, or `null` when nothing left.
  @override
  String? follow() {
    final String? commandId = _client.send(wire.decisionFollowType, const <String, Object?>{});
    _logger?.debug(
      'decision follow sent',
      op: LogOp.decisionFollow,
      fields: <String, Object?>{'sent': commandId != null},
    );
    return commandId;
  }

  /// Sends `decision.unfollow`.
  @override
  bool unfollow(String followId) =>
      _client.command(wire.decisionUnfollowType, <String, Object?>{'followId': followId});

  /// Stops observing the socket, then closes the stream of updates.
  Future<void> dispose() {
    _cancelObserve();
    return _updates.close();
  }

  void _onFrame(wire.Envelope frame) {
    final DecisionFeedUpdate? update = _updateOf(frame);
    if (update == null || _updates.isClosed) {
      return;
    }
    _logger?.debug(
      'decision follow frame received',
      op: LogOp.decisionFollow,
      fields: <String, Object?>{'type': frame.type, 'seq': frame.seq},
    );
    _updates.add(update);
  }

  DecisionFeedUpdate? _updateOf(wire.Envelope frame) {
    final Map<String, Object?>? payload = frame.payload;
    final Object? followId = payload?['followId'];
    if (followId is! String) {
      return null;
    }
    if (frame.type == wire.decisionFollowingType) {
      return DecisionFollowing(followId: followId, commandId: frame.correlationId);
    }

    final String? change = switch (frame.type) {
      wire.decisionOpenedType => 'opened',
      wire.decisionAnsweredType => 'answered',
      wire.decisionSupersededType => 'superseded',
      _ => null,
    };
    final DecisionItem? decision = change == null ? null : decisionFrom(payload?['decision']);

    return change == null || decision == null
        ? null
        : DecisionChanged(
            followId: followId,
            seq: frame.seq ?? 0,
            change: change,
            decision: decision,
          );
  }
}
