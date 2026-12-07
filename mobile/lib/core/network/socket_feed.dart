/// The edge of the socket that one subscription of a screen keeps — the decision box's follow (plan
/// 31), the watch of the runs (plan 32): it observes the frames that name no session, turns the ones
/// of its subscription into updates, says whether the socket is ready, and sends the command that
/// opens the subscription and the one that ends it, each logged in `debug` with ids and never
/// content.
///
/// Each subscription writes only what is its own — its command names and how it reads a frame.
library;

import 'dart:async';

import 'package:remote_claude/core/logging/app_logger.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

/// One subscription's edge of the socket, whose frames become [U]s.
abstract class SocketFeed<U> {
  SocketFeed(this.client, {required this.name, required this.op, this.logger}) {
    _cancelObserve = client.observe(_onFrame);
  }

  final WsClient client;
  final AppLogger? logger;

  /// What the log lines call the subscription — `decision follow`, `workflow watch`.
  final String name;

  /// The `op` of its log lines.
  final String op;

  final StreamController<U> _updates = StreamController<U>.broadcast();

  late final void Function() _cancelObserve;

  /// Every update of the subscription on this connection.
  Stream<U> get updates => _updates.stream;

  /// Whether the socket is ready, its current answer first, then as it changes.
  Stream<bool> get readiness =>
      client.statuses.map((ConnectionStatus status) => status == ConnectionStatus.ready);

  /// [frame] as an update of the subscription, or `null` when it is not one.
  U? updateOf(wire.Envelope frame);

  /// Sends [type], the command that opens the subscription; the id it left with, or `null` when
  /// nothing left.
  String? open(String type) {
    final String? commandId = client.send(type, const <String, Object?>{});
    logger?.debug('$name sent', op: op, fields: <String, Object?>{'sent': commandId != null});
    return commandId;
  }

  /// Sends [type], the command that ends the subscription [ids] name.
  bool end(String type, Map<String, Object?> ids) {
    final bool sent = client.command(type, ids);
    logger?.debug('$name ended', op: op, fields: <String, Object?>{...ids, 'sent': sent});
    return sent;
  }

  /// Stops observing the socket, then closes the stream of updates.
  Future<void> dispose() {
    _cancelObserve();
    return _updates.close();
  }

  void _onFrame(wire.Envelope frame) {
    final U? update = updateOf(frame);
    if (update == null || _updates.isClosed) {
      return;
    }
    // The type and the number — never what the frame carried.
    logger?.debug(
      '$name frame received',
      op: op,
      fields: <String, Object?>{'type': frame.type, 'seq': frame.seq},
    );
    _updates.add(update);
  }
}

/// The feed [create] makes over the socket of [ref] — one per connection, gone with it.
F socketFeedOf<F extends SocketFeed<Object?>>(
  Ref ref,
  F Function(WsClient client, {AppLogger? logger}) create,
) {
  final F feed = create(ref.watch(wsClientProvider), logger: ref.watch(appLoggerProvider));
  ref.onDispose(feed.dispose);
  return feed;
}
