/// The follow of the decision box, as the box's controller sees it (plan 31, B-16, D-03): the
/// updates of its follows, whether the socket is ready, and the two commands.
library;

import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';

/// What a frame of the box's follow says.
sealed class DecisionFeedUpdate {
  const DecisionFeedUpdate();
}

/// The follow was taken, under [followId], answering the command [commandId].
final class DecisionFollowing extends DecisionFeedUpdate {
  const DecisionFollowing({required this.followId, required this.commandId});

  final String followId;
  final String? commandId;
}

/// A decision changed: opened, answered or withdrawn.
final class DecisionChanged extends DecisionFeedUpdate {
  const DecisionChanged({
    required this.followId,
    required this.seq,
    required this.change,
    required this.decision,
  });

  final String followId;
  final int seq;

  /// `opened`, `answered` or `superseded`.
  final String change;
  final DecisionItem decision;
}

/// What the box's controller needs of the socket: the updates of its follows, whether the socket is
/// ready, and the two commands.
abstract interface class DecisionFeed {
  Stream<DecisionFeedUpdate> get updates;

  /// Whether the socket is ready, its current answer first, then as it changes.
  Stream<bool> get readiness;

  /// Sends `decision.follow`; the id it left with, or `null` when nothing left.
  String? follow();

  /// Sends `decision.unfollow`.
  bool unfollow(String followId);
}
