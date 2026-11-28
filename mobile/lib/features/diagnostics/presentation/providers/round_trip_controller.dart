/// The round trip of the health screen (plan 18, B-45, S-154): the session feature's own ping — one
/// command across every layer and back as an event —, timed by the phone and kept as a short
/// history (D-59).
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/network/connection_stats.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/session/session.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'round_trip_controller.g.dart';

/// How many round trips the history keeps.
const int roundTripHistory = 10;

/// One round trip: when it left, and how long the answer took once it came.
class RoundTrip extends Equatable {
  const RoundTrip({required this.nonce, required this.sentAt, this.took, this.pingCount});

  final String nonce;
  final DateTime sentAt;

  /// `null` while the answer has not come.
  final Duration? took;
  final int? pingCount;

  @override
  List<Object?> get props => <Object?>[nonce, sentAt, took, pingCount];
}

/// The round trips of this screen, newest first.
class RoundTripBoard extends Equatable {
  const RoundTripBoard({this.trips = const <RoundTrip>[], this.notSent = false});

  final List<RoundTrip> trips;

  /// The last ping did not leave — the socket was not ready.
  final bool notSent;

  /// One is on its way: the next waits for it.
  bool get sending => trips.isNotEmpty && trips.first.took == null;

  @override
  List<Object?> get props => <Object?>[trips, notSent];
}

/// Sends a ping and times its pong.
@riverpod
class RoundTripController extends _$RoundTripController {
  @override
  RoundTripBoard build() {
    ref.listen<SessionScreenState>(
      sessionStreamControllerProvider,
      (SessionScreenState? previous, SessionScreenState next) => _answered(next.stream.pongs),
    );
    return const RoundTripBoard();
  }

  /// Sends one — never a second while one is on its way.
  void ping() {
    if (state.sending) {
      return;
    }
    ref.read(sessionStreamControllerProvider.notifier).ping();
    final SessionScreenState screen = ref.read(sessionStreamControllerProvider);
    final String? nonce = screen.pendingNonce;

    if (nonce == null || !screen.isSending) {
      state = RoundTripBoard(trips: state.trips, notSent: true);
      return;
    }

    state = RoundTripBoard(
      trips: <RoundTrip>[
        RoundTrip(nonce: nonce, sentAt: DateTime.now()),
        ...state.trips,
      ].take(roundTripHistory).toList(growable: false),
    );
  }

  void _answered(List<Pong> pongs) {
    final DateTime now = DateTime.now();
    final Map<String, Pong> byNonce = <String, Pong>{
      for (final Pong pong in pongs) pong.nonce: pong,
    };

    state = RoundTripBoard(
      notSent: state.notSent,
      trips: <RoundTrip>[
        for (final RoundTrip trip in state.trips)
          trip.took == null && byNonce.containsKey(trip.nonce)
              ? RoundTrip(
                  nonce: trip.nonce,
                  sentAt: trip.sentAt,
                  took: now.difference(trip.sentAt),
                  pingCount: byNonce[trip.nonce]!.pingCount,
                )
              : trip,
      ],
    );
  }
}

/// What the socket knows of itself — read again at each change of the connection (S-155).
@riverpod
ConnectionStats connectionStats(Ref ref) {
  ref.watch(connectionStatusProvider);
  return ref.watch(wsClientProvider).stats;
}

/// Whether the socket is ready now — the round trip is off, and says why, when it is not.
@riverpod
bool socketReady(Ref ref) => ref.watch(connectionStatusProvider).value == ConnectionStatus.ready;
