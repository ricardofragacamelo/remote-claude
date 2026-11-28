// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'round_trip_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Sends a ping and times its pong.

@ProviderFor(RoundTripController)
final roundTripControllerProvider = RoundTripControllerProvider._();

/// Sends a ping and times its pong.
final class RoundTripControllerProvider
    extends $NotifierProvider<RoundTripController, RoundTripBoard> {
  /// Sends a ping and times its pong.
  RoundTripControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'roundTripControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$roundTripControllerHash();

  @$internal
  @override
  RoundTripController create() => RoundTripController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RoundTripBoard value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RoundTripBoard>(value),
    );
  }
}

String _$roundTripControllerHash() => r'023cf91b6337948087ac3fab54685735ea4ff8da';

/// Sends a ping and times its pong.

abstract class _$RoundTripController extends $Notifier<RoundTripBoard> {
  RoundTripBoard build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<RoundTripBoard, RoundTripBoard>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<RoundTripBoard, RoundTripBoard>,
              RoundTripBoard,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// What the socket knows of itself — read again at each change of the connection (S-155).

@ProviderFor(connectionStats)
final connectionStatsProvider = ConnectionStatsProvider._();

/// What the socket knows of itself — read again at each change of the connection (S-155).

final class ConnectionStatsProvider
    extends $FunctionalProvider<ConnectionStats, ConnectionStats, ConnectionStats>
    with $Provider<ConnectionStats> {
  /// What the socket knows of itself — read again at each change of the connection (S-155).
  ConnectionStatsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'connectionStatsProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$connectionStatsHash();

  @$internal
  @override
  $ProviderElement<ConnectionStats> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ConnectionStats create(Ref ref) {
    return connectionStats(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ConnectionStats value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ConnectionStats>(value),
    );
  }
}

String _$connectionStatsHash() => r'1f0566a8d11950905424e26173ffac537830291a';

/// Whether the socket is ready now — the round trip is off, and says why, when it is not.

@ProviderFor(socketReady)
final socketReadyProvider = SocketReadyProvider._();

/// Whether the socket is ready now — the round trip is off, and says why, when it is not.

final class SocketReadyProvider extends $FunctionalProvider<bool, bool, bool> with $Provider<bool> {
  /// Whether the socket is ready now — the round trip is off, and says why, when it is not.
  SocketReadyProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'socketReadyProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$socketReadyHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return socketReady(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<bool>(value));
  }
}

String _$socketReadyHash() => r'4e97b82ec0275617f47951dc813e7ab8e4942a36';
