/// The runs' edge of the socket, driven by a test: what it sent, and frames it is told arrived.
library;

import 'dart:async';

import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';

class FakeWorkflowFeed implements WorkflowFeed {
  final StreamController<WorkflowFeedUpdate> _updates =
      StreamController<WorkflowFeedUpdate>.broadcast();
  final StreamController<ConnectionStatus> _statuses =
      StreamController<ConnectionStatus>.broadcast();

  /// What `watch` answers next, or `null` for a socket that is down.
  String? nextCommandId = 'cmd-1';

  /// How many watches were asked.
  int watches = 0;

  /// The watches let go of.
  final List<String> unwatched = <String>[];

  ConnectionStatus status = ConnectionStatus.ready;

  @override
  Stream<WorkflowFeedUpdate> get updates => _updates.stream;

  @override
  Stream<bool> get readiness => Stream<bool>.multi((MultiStreamController<bool> controller) {
    controller.add(status == ConnectionStatus.ready);
    final StreamSubscription<ConnectionStatus> subscription = _statuses.stream.listen(
      (ConnectionStatus next) => controller.add(next == ConnectionStatus.ready),
    );
    controller.onCancel = subscription.cancel;
  });

  @override
  String? watch() {
    watches += 1;
    return nextCommandId;
  }

  @override
  bool unwatch(String watchId) {
    unwatched.add(watchId);
    return true;
  }

  /// The socket moves to [next].
  void move(ConnectionStatus next) {
    status = next;
    _statuses.add(next);
  }

  /// A frame of the watch arrives.
  void receive(WorkflowFeedUpdate update) => _updates.add(update);

  /// The ack of the watch, as the server would answer [commandId].
  void watching(String watchId, {String? commandId = 'cmd-1'}) =>
      receive(WorkflowWatching(watchId: watchId, commandId: commandId));
}
