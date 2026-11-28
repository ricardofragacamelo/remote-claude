/// What the socket knows of itself — "This device" of the health screen (plan 18, B-45, D-57).
///
/// The same facts the web's `WsClient.stats()` gives "This browser" (D-50): the server's version and
/// limits from `connection.ready`, since when it is connected, how many times it came back, the last
/// replay that came with a hole, and how far the server's clock is from the phone's. Pure Dart, kept
/// by the [WsClient] as frames arrive.
library;

import 'package:equatable/equatable.dart';

/// The limits `connection.ready` announced.
class ConnectionLimits extends Equatable {
  const ConnectionLimits({
    required this.maxFrameBytes,
    required this.maxFramesPerSecond,
    required this.maxAttachedSessions,
    required this.replayBufferSize,
  });

  final int maxFrameBytes;
  final int maxFramesPerSecond;
  final int maxAttachedSessions;
  final int replayBufferSize;

  @override
  List<Object?> get props => <Object?>[
    maxFrameBytes,
    maxFramesPerSecond,
    maxAttachedSessions,
    replayBufferSize,
  ];
}

/// The connection's facts, as of now.
class ConnectionStats extends Equatable {
  const ConnectionStats({
    this.serverVersion,
    this.connectedSince,
    this.reconnections = 0,
    this.lastGapAt,
    this.limits,
    this.clockOffset,
  });

  /// The backend's version, as `connection.ready` said — `null` before the first one.
  final String? serverVersion;

  /// When the socket in use became ready — `null` while it is not.
  final DateTime? connectedSince;

  /// How many times a socket became ready after the first.
  final int reconnections;

  /// When a replay last came back with a hole (`session.attached` with `gap`), if ever.
  final DateTime? lastGapAt;

  /// What the server will accept — `null` before the first `connection.ready`.
  final ConnectionLimits? limits;

  /// The server's clock minus the phone's, read from the `ts` of the last `connection.ready`.
  final Duration? clockOffset;

  @override
  List<Object?> get props => <Object?>[
    serverVersion,
    connectedSince,
    reconnections,
    lastGapAt,
    limits,
    clockOffset,
  ];
}

/// The limits in a `connection.ready` payload, or `null` when they are not all integers.
ConnectionLimits? limitsFrom(Object? limits) {
  if (limits is! Map) {
    return null;
  }

  final Object? bytes = limits['maxFrameBytes'];
  final Object? rate = limits['maxFramesPerSecond'];
  final Object? sessions = limits['maxAttachedSessions'];
  final Object? replay = limits['replayBufferSize'];

  if (bytes is! int || rate is! int || sessions is! int || replay is! int) {
    return null;
  }

  return ConnectionLimits(
    maxFrameBytes: bytes,
    maxFramesPerSecond: rate,
    maxAttachedSessions: sessions,
    replayBufferSize: replay,
  );
}
