// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workflow_watch.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The watch, for the app's whole life — held only while a screen holds it.

@ProviderFor(workflowWatch)
final workflowWatchProvider = WorkflowWatchProvider._();

/// The watch, for the app's whole life — held only while a screen holds it.

final class WorkflowWatchProvider
    extends $FunctionalProvider<WorkflowWatch, WorkflowWatch, WorkflowWatch>
    with $Provider<WorkflowWatch> {
  /// The watch, for the app's whole life — held only while a screen holds it.
  WorkflowWatchProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'workflowWatchProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowWatchHash();

  @$internal
  @override
  $ProviderElement<WorkflowWatch> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  WorkflowWatch create(Ref ref) {
    return workflowWatch(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(WorkflowWatch value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<WorkflowWatch>(value),
    );
  }
}

String _$workflowWatchHash() => r'1af00a9a7564ac8cfdabcd4d424221546f91cdae';
