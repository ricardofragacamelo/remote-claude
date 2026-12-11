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

String _$workflowRunsControllerHash() => r'34f07bc4d3a5033a6b89fb04a3f7e5e9c898db32';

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

String _$workflowRunControllerHash() => r'26f57c96144e8dbcf149da52436db2efafe5db46';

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

@ProviderFor(runEvidence)
final runEvidenceProvider = RunEvidenceFamily._();

final class RunEvidenceProvider
    extends
        $FunctionalProvider<AsyncValue<RunEvidenceText>, RunEvidenceText, FutureOr<RunEvidenceText>>
    with $FutureModifier<RunEvidenceText>, $FutureProvider<RunEvidenceText> {
  RunEvidenceProvider._({
    required RunEvidenceFamily super.from,
    required RunEvidenceAsk super.argument,
  }) : super(
         retry: neverRetry,
         name: r'runEvidenceProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$runEvidenceHash();

  @override
  String toString() {
    return r'runEvidenceProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<RunEvidenceText> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<RunEvidenceText> create(Ref ref) {
    final argument = this.argument as RunEvidenceAsk;
    return runEvidence(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is RunEvidenceProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$runEvidenceHash() => r'ed55329de346aaa6e1c7a56e668dcd722a509b33';

final class RunEvidenceFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<RunEvidenceText>, RunEvidenceAsk> {
  RunEvidenceFamily._()
    : super(
        retry: neverRetry,
        name: r'runEvidenceProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  RunEvidenceProvider call(RunEvidenceAsk ask) => RunEvidenceProvider._(argument: ask, from: this);

  @override
  String toString() => r'runEvidenceProvider';
}

/// The guidance written for a remediation, by run and entry — kept while the app lives, so a
/// reconnection, or leaving the run and coming back, loses none of it (S-207).

@ProviderFor(RemedyDrafts)
final remedyDraftsProvider = RemedyDraftsProvider._();

/// The guidance written for a remediation, by run and entry — kept while the app lives, so a
/// reconnection, or leaving the run and coming back, loses none of it (S-207).
final class RemedyDraftsProvider extends $NotifierProvider<RemedyDrafts, Map<String, String>> {
  /// The guidance written for a remediation, by run and entry — kept while the app lives, so a
  /// reconnection, or leaving the run and coming back, loses none of it (S-207).
  RemedyDraftsProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'remedyDraftsProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$remedyDraftsHash();

  @$internal
  @override
  RemedyDrafts create() => RemedyDrafts();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Map<String, String> value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<Map<String, String>>(value),
    );
  }
}

String _$remedyDraftsHash() => r'cc89e534851bc5f3caee9657e2fea9602afa0d73';

/// The guidance written for a remediation, by run and entry — kept while the app lives, so a
/// reconnection, or leaving the run and coming back, loses none of it (S-207).

abstract class _$RemedyDrafts extends $Notifier<Map<String, String>> {
  Map<String, String> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<Map<String, String>, Map<String, String>>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<Map<String, String>, Map<String, String>>,
              Map<String, String>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
