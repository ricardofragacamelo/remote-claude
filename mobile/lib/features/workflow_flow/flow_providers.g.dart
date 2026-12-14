// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'flow_providers.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The flow's edge of the backend.

@ProviderFor(flowApiDataSource)
final flowApiDataSourceProvider = FlowApiDataSourceProvider._();

/// The flow's edge of the backend.

final class FlowApiDataSourceProvider
    extends $FunctionalProvider<FlowApiDataSource, FlowApiDataSource, FlowApiDataSource>
    with $Provider<FlowApiDataSource> {
  /// The flow's edge of the backend.
  FlowApiDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'flowApiDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$flowApiDataSourceHash();

  @$internal
  @override
  $ProviderElement<FlowApiDataSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  FlowApiDataSource create(Ref ref) {
    return flowApiDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(FlowApiDataSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<FlowApiDataSource>(value),
    );
  }
}

String _$flowApiDataSourceHash() => r'343ec106175595d9fc88b814918f9c8156d05bb9';

/// The flow repository.

@ProviderFor(runGraphRepository)
final runGraphRepositoryProvider = RunGraphRepositoryProvider._();

/// The flow repository.

final class RunGraphRepositoryProvider
    extends $FunctionalProvider<RunGraphRepository, RunGraphRepository, RunGraphRepository>
    with $Provider<RunGraphRepository> {
  /// The flow repository.
  RunGraphRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'runGraphRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$runGraphRepositoryHash();

  @$internal
  @override
  $ProviderElement<RunGraphRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  RunGraphRepository create(Ref ref) {
    return runGraphRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RunGraphRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RunGraphRepository>(value),
    );
  }
}

String _$runGraphRepositoryHash() => r'9960d8ad44162dc4de81203844bb0c384f468a51';
