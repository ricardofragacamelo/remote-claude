// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'probe.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The probe's edge of the backend.

@ProviderFor(probeRepository)
final probeRepositoryProvider = ProbeRepositoryProvider._();

/// The probe's edge of the backend.

final class ProbeRepositoryProvider
    extends $FunctionalProvider<ProbeRepository, ProbeRepository, ProbeRepository>
    with $Provider<ProbeRepository> {
  /// The probe's edge of the backend.
  ProbeRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'probeRepositoryProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$probeRepositoryHash();

  @$internal
  @override
  $ProviderElement<ProbeRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  ProbeRepository create(Ref ref) {
    return probeRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ProbeRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<ProbeRepository>(value),
    );
  }
}

String _$probeRepositoryHash() => r'25c6dbc7b4ac185d3608bf00ff549f862e83bc6f';

/// One probe at a time from this screen — the backend holds one at a time for the whole machine.

@ProviderFor(ProbeController)
final probeControllerProvider = ProbeControllerProvider._();

/// One probe at a time from this screen — the backend holds one at a time for the whole machine.
final class ProbeControllerProvider extends $NotifierProvider<ProbeController, ProbeState> {
  /// One probe at a time from this screen — the backend holds one at a time for the whole machine.
  ProbeControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'probeControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$probeControllerHash();

  @$internal
  @override
  ProbeController create() => ProbeController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ProbeState value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<ProbeState>(value));
  }
}

String _$probeControllerHash() => r'699e1be89bab80ac1c70a9e491099ac5e588e0cc';

/// One probe at a time from this screen — the backend holds one at a time for the whole machine.

abstract class _$ProbeController extends $Notifier<ProbeState> {
  ProbeState build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<ProbeState, ProbeState>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<ProbeState, ProbeState>,
              ProbeState,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
