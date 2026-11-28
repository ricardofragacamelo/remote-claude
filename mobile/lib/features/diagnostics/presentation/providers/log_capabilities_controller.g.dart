// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'log_capabilities_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(LogCapabilitiesController)
final logCapabilitiesControllerProvider = LogCapabilitiesControllerProvider._();

final class LogCapabilitiesControllerProvider
    extends $AsyncNotifierProvider<LogCapabilitiesController, LogCapabilities> {
  LogCapabilitiesControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: _neverRetry,
        name: r'logCapabilitiesControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$logCapabilitiesControllerHash();

  @$internal
  @override
  LogCapabilitiesController create() => LogCapabilitiesController();
}

String _$logCapabilitiesControllerHash() => r'9cac994e24b2701e276e3255127a9ba355c55615';

abstract class _$LogCapabilitiesController extends $AsyncNotifier<LogCapabilities> {
  FutureOr<LogCapabilities> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<LogCapabilities>, LogCapabilities>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<LogCapabilities>, LogCapabilities>,
              AsyncValue<LogCapabilities>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// Whether whoever is signed in operates the installation — `false` signed out, before the answer,
/// and when it did not come (D-54).

@ProviderFor(operatesInstallation)
final operatesInstallationProvider = OperatesInstallationProvider._();

/// Whether whoever is signed in operates the installation — `false` signed out, before the answer,
/// and when it did not come (D-54).

final class OperatesInstallationProvider extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  /// Whether whoever is signed in operates the installation — `false` signed out, before the answer,
  /// and when it did not come (D-54).
  OperatesInstallationProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'operatesInstallationProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$operatesInstallationHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return operatesInstallation(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<bool>(value));
  }
}

String _$operatesInstallationHash() => r'9ce54f666f39952b545e65406a9aece0c2c61de8';

/// Whether the backend logs above its configured level — said to an operator only, on the entry of
/// "Logs and diagnostics", for as long as it lasts (D-06, S-143; the web's D-33).

@ProviderFor(backendLevelRaised)
final backendLevelRaisedProvider = BackendLevelRaisedProvider._();

/// Whether the backend logs above its configured level — said to an operator only, on the entry of
/// "Logs and diagnostics", for as long as it lasts (D-06, S-143; the web's D-33).

final class BackendLevelRaisedProvider extends $FunctionalProvider<bool, bool, bool>
    with $Provider<bool> {
  /// Whether the backend logs above its configured level — said to an operator only, on the entry of
  /// "Logs and diagnostics", for as long as it lasts (D-06, S-143; the web's D-33).
  BackendLevelRaisedProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'backendLevelRaisedProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$backendLevelRaisedHash();

  @$internal
  @override
  $ProviderElement<bool> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  bool create(Ref ref) {
    return backendLevelRaised(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<bool>(value));
  }
}

String _$backendLevelRaisedHash() => r'abf201d7eac3c02359c9236998f9c2513c68a721';
