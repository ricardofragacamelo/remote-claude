// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workflow_providers.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The workflows' edge of the backend.

@ProviderFor(workflowApiDataSource)
final workflowApiDataSourceProvider = WorkflowApiDataSourceProvider._();

/// The workflows' edge of the backend.

final class WorkflowApiDataSourceProvider
    extends $FunctionalProvider<WorkflowApiDataSource, WorkflowApiDataSource, WorkflowApiDataSource>
    with $Provider<WorkflowApiDataSource> {
  /// The workflows' edge of the backend.
  WorkflowApiDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'workflowApiDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowApiDataSourceHash();

  @$internal
  @override
  $ProviderElement<WorkflowApiDataSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  WorkflowApiDataSource create(Ref ref) {
    return workflowApiDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(WorkflowApiDataSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<WorkflowApiDataSource>(value),
    );
  }
}

String _$workflowApiDataSourceHash() => r'9d4c973381130df446d68f27e15d79ac4317e3c7';

/// The workflow repository.

@ProviderFor(workflowRepository)
final workflowRepositoryProvider = WorkflowRepositoryProvider._();

/// The workflow repository.

final class WorkflowRepositoryProvider
    extends $FunctionalProvider<WorkflowRepository, WorkflowRepository, WorkflowRepository>
    with $Provider<WorkflowRepository> {
  /// The workflow repository.
  WorkflowRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'workflowRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowRepositoryHash();

  @$internal
  @override
  $ProviderElement<WorkflowRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  WorkflowRepository create(Ref ref) {
    return workflowRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(WorkflowRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<WorkflowRepository>(value),
    );
  }
}

String _$workflowRepositoryHash() => r'393fc4ee2ba3bd203f8a8bc477e38e085fcc7b73';

/// The runs' edge of the socket — one per connection, gone with it.

@ProviderFor(workflowWsDataSource)
final workflowWsDataSourceProvider = WorkflowWsDataSourceProvider._();

/// The runs' edge of the socket — one per connection, gone with it.

final class WorkflowWsDataSourceProvider
    extends $FunctionalProvider<WorkflowFeed, WorkflowFeed, WorkflowFeed>
    with $Provider<WorkflowFeed> {
  /// The runs' edge of the socket — one per connection, gone with it.
  WorkflowWsDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'workflowWsDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowWsDataSourceHash();

  @$internal
  @override
  $ProviderElement<WorkflowFeed> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  WorkflowFeed create(Ref ref) {
    return workflowWsDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(WorkflowFeed value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<WorkflowFeed>(value),
    );
  }
}

String _$workflowWsDataSourceHash() => r'afe5a278cad4f9d1e6394da630c3538309bc4365';
