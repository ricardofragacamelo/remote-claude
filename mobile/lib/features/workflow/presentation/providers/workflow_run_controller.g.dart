// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'workflow_run_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The runs of the person, the active ones first.

@ProviderFor(WorkflowRunsController)
final workflowRunsControllerProvider = WorkflowRunsControllerProvider._();

/// The runs of the person, the active ones first.
final class WorkflowRunsControllerProvider
    extends $AsyncNotifierProvider<WorkflowRunsController, List<RunSummary>> {
  /// The runs of the person, the active ones first.
  WorkflowRunsControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: neverRetry,
        name: r'workflowRunsControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowRunsControllerHash();

  @$internal
  @override
  WorkflowRunsController create() => WorkflowRunsController();
}

String _$workflowRunsControllerHash() => r'8af6d16a08f4b35e43c469a4cd4328794a68e744';

/// The runs of the person, the active ones first.

abstract class _$WorkflowRunsController extends $AsyncNotifier<List<RunSummary>> {
  FutureOr<List<RunSummary>> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<List<RunSummary>>, List<RunSummary>>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<List<RunSummary>>, List<RunSummary>>,
              AsyncValue<List<RunSummary>>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

/// One run, whole and live.

@ProviderFor(WorkflowRunController)
final workflowRunControllerProvider = WorkflowRunControllerFamily._();

/// One run, whole and live.
final class WorkflowRunControllerProvider
    extends $AsyncNotifierProvider<WorkflowRunController, WorkflowRun> {
  /// One run, whole and live.
  WorkflowRunControllerProvider._({
    required WorkflowRunControllerFamily super.from,
    required String super.argument,
  }) : super(
         retry: neverRetry,
         name: r'workflowRunControllerProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$workflowRunControllerHash();

  @override
  String toString() {
    return r'workflowRunControllerProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  WorkflowRunController create() => WorkflowRunController();

  @override
  bool operator ==(Object other) {
    return other is WorkflowRunControllerProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$workflowRunControllerHash() => r'ea084e670f31595bb51cbab45a9cc1819339ba18';

/// One run, whole and live.

final class WorkflowRunControllerFamily extends $Family
    with
        $ClassFamilyOverride<
          WorkflowRunController,
          AsyncValue<WorkflowRun>,
          WorkflowRun,
          FutureOr<WorkflowRun>,
          String
        > {
  WorkflowRunControllerFamily._()
    : super(
        retry: neverRetry,
        name: r'workflowRunControllerProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// One run, whole and live.

  WorkflowRunControllerProvider call(String runId) =>
      WorkflowRunControllerProvider._(argument: runId, from: this);

  @override
  String toString() => r'workflowRunControllerProvider';
}

/// One run, whole and live.

abstract class _$WorkflowRunController extends $AsyncNotifier<WorkflowRun> {
  late final _$args = ref.$arg as String;
  String get runId => _$args;

  FutureOr<WorkflowRun> build(String runId);
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<WorkflowRun>, WorkflowRun>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<WorkflowRun>, WorkflowRun>,
              AsyncValue<WorkflowRun>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, () => build(_$args));
  }
}

/// The name of the workflow that opened the run [runId] — what a session it opened says (S-218).

@ProviderFor(workflowRunName)
final workflowRunNameProvider = WorkflowRunNameFamily._();

/// The name of the workflow that opened the run [runId] — what a session it opened says (S-218).

final class WorkflowRunNameProvider
    extends $FunctionalProvider<AsyncValue<String>, String, FutureOr<String>>
    with $FutureModifier<String>, $FutureProvider<String> {
  /// The name of the workflow that opened the run [runId] — what a session it opened says (S-218).
  WorkflowRunNameProvider._({
    required WorkflowRunNameFamily super.from,
    required String super.argument,
  }) : super(
         retry: neverRetry,
         name: r'workflowRunNameProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$workflowRunNameHash();

  @override
  String toString() {
    return r'workflowRunNameProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<String> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<String> create(Ref ref) {
    final argument = this.argument as String;
    return workflowRunName(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is WorkflowRunNameProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$workflowRunNameHash() => r'b7c6d4a9c9f970a3d8573f11b93fcfa4f26e3eed';

/// The name of the workflow that opened the run [runId] — what a session it opened says (S-218).

final class WorkflowRunNameFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<String>, String> {
  WorkflowRunNameFamily._()
    : super(
        retry: neverRetry,
        name: r'workflowRunNameProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The name of the workflow that opened the run [runId] — what a session it opened says (S-218).

  WorkflowRunNameProvider call(String runId) =>
      WorkflowRunNameProvider._(argument: runId, from: this);

  @override
  String toString() => r'workflowRunNameProvider';
}
