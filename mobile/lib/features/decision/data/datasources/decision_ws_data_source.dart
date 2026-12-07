/// The edge of the socket that follows the decision box (plan 31, B-16, D-03).
///
/// It sends `decision.follow` and `decision.unfollow`, and turns `decision.following` and the three
/// `decision.*` events into [DecisionFeedUpdate]s — and nothing else. None of these frames names a
/// session, so they reach the observers of the socket; their `seq` belongs to the `followId`.
library;

import 'package:remote_claude/core/logging/log_operations.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/socket_feed.dart';
import 'package:remote_claude/features/decision/data/mappers/decision_mapper.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';

/// Reads and writes the frames of the box's follow.
class DecisionWsDataSource extends SocketFeed<DecisionFeedUpdate> implements DecisionFeed {
  DecisionWsDataSource(super.client, {super.logger})
    : super(name: 'decision follow', op: LogOp.decisionFollow);

  /// Sends `decision.follow`. Answers the id it left with, or `null` when nothing left.
  @override
  String? follow() => open(wire.decisionFollowType);

  /// Sends `decision.unfollow`.
  @override
  bool unfollow(String followId) =>
      end(wire.decisionUnfollowType, <String, Object?>{'followId': followId});

  @override
  DecisionFeedUpdate? updateOf(wire.Envelope frame) {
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
