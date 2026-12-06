/// The box's edge of the socket, driven by a test: what it sent, and frames it is told arrived.
library;

import 'dart:async';

import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';

class FakeDecisionFeed implements DecisionFeed {
  final StreamController<DecisionFeedUpdate> _updates =
      StreamController<DecisionFeedUpdate>.broadcast();
  final StreamController<ConnectionStatus> _statuses =
      StreamController<ConnectionStatus>.broadcast();

  /// What `follow` answers next, or `null` for a socket that is down.
  String? nextCommandId = 'cmd-1';

  /// How many follows were asked.
  int follows = 0;

  /// The follows let go of.
  final List<String> unfollowed = <String>[];

  ConnectionStatus status = ConnectionStatus.ready;

  @override
  Stream<DecisionFeedUpdate> get updates => _updates.stream;

  @override
  Stream<bool> get readiness => Stream<bool>.multi((MultiStreamController<bool> controller) {
    controller.add(status == ConnectionStatus.ready);
    final StreamSubscription<ConnectionStatus> subscription = _statuses.stream.listen(
      (ConnectionStatus next) => controller.add(next == ConnectionStatus.ready),
    );
    controller.onCancel = subscription.cancel;
  });

  @override
  String? follow() {
    follows += 1;
    return nextCommandId;
  }

  @override
  bool unfollow(String followId) {
    unfollowed.add(followId);
    return true;
  }

  /// The socket moves to [next].
  void move(ConnectionStatus next) {
    status = next;
    _statuses.add(next);
  }

  /// A frame of the box arrives.
  void receive(DecisionFeedUpdate update) => _updates.add(update);
}
