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

String _$workflowWsDataSourceHash() => r'e67b1e00f1f5b8b54ad3666d61552b55c0e7c470';

/// Sharing a run as a file (plan 33, B-24): the export, the folder of the share sheet of plan 18,
/// its sheet, and the "save as" of plan 25 where there is no sheet (D-19, D-22).

@ProviderFor(shareRun)
final shareRunProvider = ShareRunProvider._();

/// Sharing a run as a file (plan 33, B-24): the export, the folder of the share sheet of plan 18,
/// its sheet, and the "save as" of plan 25 where there is no sheet (D-19, D-22).

final class ShareRunProvider extends $FunctionalProvider<ShareRun, ShareRun, ShareRun>
    with $Provider<ShareRun> {
  /// Sharing a run as a file (plan 33, B-24): the export, the folder of the share sheet of plan 18,
  /// its sheet, and the "save as" of plan 25 where there is no sheet (D-19, D-22).
  ShareRunProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'shareRunProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$shareRunHash();

  @$internal
  @override
  $ProviderElement<ShareRun> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  ShareRun create(Ref ref) {
    return shareRun(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ShareRun value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<ShareRun>(value));
  }
}

String _$shareRunHash() => r'79a7eb430c5a525d5c7b9d9ff48d2d46f0aeaea6';
