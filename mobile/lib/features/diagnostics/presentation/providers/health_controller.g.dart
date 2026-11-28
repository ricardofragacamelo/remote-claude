// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'health_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The last report that came, for the length of the app's life — what an unreachable backend
/// leaves on screen (B-43).

@ProviderFor(LastHealthReport)
final lastHealthReportProvider = LastHealthReportProvider._();

/// The last report that came, for the length of the app's life — what an unreachable backend
/// leaves on screen (B-43).
final class LastHealthReportProvider extends $NotifierProvider<LastHealthReport, HealthReport?> {
  /// The last report that came, for the length of the app's life — what an unreachable backend
  /// leaves on screen (B-43).
  LastHealthReportProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'lastHealthReportProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$lastHealthReportHash();

  @$internal
  @override
  LastHealthReport create() => LastHealthReport();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(HealthReport? value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<HealthReport?>(value),
    );
  }
}

String _$lastHealthReportHash() => r'a98aaf044014c104b4eca5e1ea3daf8b3d095200';

/// The last report that came, for the length of the app's life — what an unreachable backend
/// leaves on screen (B-43).

abstract class _$LastHealthReport extends $Notifier<HealthReport?> {
  HealthReport? build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<HealthReport?, HealthReport?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<HealthReport?, HealthReport?>,
              HealthReport?,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// The health of the installation, as the screen shows it.

@ProviderFor(HealthController)
final healthControllerProvider = HealthControllerProvider._();

/// The health of the installation, as the screen shows it.
final class HealthControllerProvider extends $NotifierProvider<HealthController, HealthBoard> {
  /// The health of the installation, as the screen shows it.
  HealthControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'healthControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$healthControllerHash();

  @$internal
  @override
  HealthController create() => HealthController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(HealthBoard value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<HealthBoard>(value),
    );
  }
}

String _$healthControllerHash() => r'8c6c0d5fa1f822289bdd86063069236626ba0bd3';

/// The health of the installation, as the screen shows it.

abstract class _$HealthController extends $Notifier<HealthBoard> {
  HealthBoard build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<HealthBoard, HealthBoard>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<HealthBoard, HealthBoard>,
              HealthBoard,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
