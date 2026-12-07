// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workflow_list_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The workflows of the person, and the global switch.

@ProviderFor(WorkflowListController)
final workflowListControllerProvider = WorkflowListControllerProvider._();

/// The workflows of the person, and the global switch.
final class WorkflowListControllerProvider
    extends $AsyncNotifierProvider<WorkflowListController, WorkflowList> {
  /// The workflows of the person, and the global switch.
  WorkflowListControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: neverRetry,
        name: r'workflowListControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowListControllerHash();

  @$internal
  @override
  WorkflowListController create() => WorkflowListController();
}

String _$workflowListControllerHash() => r'82317e2b6f76ee1e0e069d52dffecfa3939cd630';

/// The workflows of the person, and the global switch.

abstract class _$WorkflowListController extends $AsyncNotifier<WorkflowList> {
  FutureOr<WorkflowList> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<WorkflowList>, WorkflowList>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<WorkflowList>, WorkflowList>,
              AsyncValue<WorkflowList>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// One workflow, whole — what its sheet offers is read from here, never from the row (D-34).

@ProviderFor(workflowDetail)
final workflowDetailProvider = WorkflowDetailFamily._();

/// One workflow, whole — what its sheet offers is read from here, never from the row (D-34).

final class WorkflowDetailProvider
    extends
        $FunctionalProvider<AsyncValue<WorkflowDetail>, WorkflowDetail, FutureOr<WorkflowDetail>>
    with $FutureModifier<WorkflowDetail>, $FutureProvider<WorkflowDetail> {
  /// One workflow, whole — what its sheet offers is read from here, never from the row (D-34).
  WorkflowDetailProvider._({
    required WorkflowDetailFamily super.from,
    required String super.argument,
  }) : super(
         retry: neverRetry,
         name: r'workflowDetailProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$workflowDetailHash();

  @override
  String toString() {
    return r'workflowDetailProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<WorkflowDetail> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<WorkflowDetail> create(Ref ref) {
    final argument = this.argument as String;
    return workflowDetail(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is WorkflowDetailProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$workflowDetailHash() => r'60d6524a1f44a2799801e8304f3642e2200fcbfd';

/// One workflow, whole — what its sheet offers is read from here, never from the row (D-34).

final class WorkflowDetailFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<WorkflowDetail>, String> {
  WorkflowDetailFamily._()
    : super(
        retry: neverRetry,
        name: r'workflowDetailProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// One workflow, whole — what its sheet offers is read from here, never from the row (D-34).

  WorkflowDetailProvider call(String workflowId) =>
      WorkflowDetailProvider._(argument: workflowId, from: this);

  @override
  String toString() => r'workflowDetailProvider';
}
