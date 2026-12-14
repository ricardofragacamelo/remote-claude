// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'run_graph_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// How long the events of a run are gathered into one read (S-134).

@ProviderFor(flowReadDelay)
final flowReadDelayProvider = FlowReadDelayProvider._();

/// How long the events of a run are gathered into one read (S-134).

final class FlowReadDelayProvider extends $FunctionalProvider<Duration, Duration, Duration>
    with $Provider<Duration> {
  /// How long the events of a run are gathered into one read (S-134).
  FlowReadDelayProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'flowReadDelayProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$flowReadDelayHash();

  @$internal
  @override
  $ProviderElement<Duration> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  Duration create(Ref ref) {
    return flowReadDelay(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(Duration value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<Duration>(value));
  }
}

String _$flowReadDelayHash() => r'ac9e57eab1416d0a6a07d593eed2f961f2b717e7';

/// The flow of run [runId].

@ProviderFor(RunGraphController)
final runGraphControllerProvider = RunGraphControllerFamily._();

/// The flow of run [runId].
final class RunGraphControllerProvider
    extends $AsyncNotifierProvider<RunGraphController, RunFlowView> {
  /// The flow of run [runId].
  RunGraphControllerProvider._({
    required RunGraphControllerFamily super.from,
    required String super.argument,
  }) : super(
         retry: neverRetry,
         name: r'runGraphControllerProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$runGraphControllerHash();

  @override
  String toString() {
    return r'runGraphControllerProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  RunGraphController create() => RunGraphController();

  @override
  bool operator ==(Object other) {
    return other is RunGraphControllerProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$runGraphControllerHash() => r'479ddb1261674fe08a5734de7847142b33e13a99';

/// The flow of run [runId].

final class RunGraphControllerFamily extends $Family
    with
        $ClassFamilyOverride<
          RunGraphController,
          AsyncValue<RunFlowView>,
          RunFlowView,
          FutureOr<RunFlowView>,
          String
        > {
  RunGraphControllerFamily._()
    : super(
        retry: neverRetry,
        name: r'runGraphControllerProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The flow of run [runId].

  RunGraphControllerProvider call(String runId) =>
      RunGraphControllerProvider._(argument: runId, from: this);

  @override
  String toString() => r'runGraphControllerProvider';
}

/// The flow of run [runId].

abstract class _$RunGraphController extends $AsyncNotifier<RunFlowView> {
  late final _$args = ref.$arg as String;
  String get runId => _$args;

  FutureOr<RunFlowView> build(String runId);
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<RunFlowView>, RunFlowView>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<RunFlowView>, RunFlowView>,
              AsyncValue<RunFlowView>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, () => build(_$args));
  }
}

/// The graph of the active (or latest) version of workflow [workflowId], without a run (S-146) —
/// `null` when that version has none.

@ProviderFor(workflowFlowGraph)
final workflowFlowGraphProvider = WorkflowFlowGraphFamily._();

/// The graph of the active (or latest) version of workflow [workflowId], without a run (S-146) —
/// `null` when that version has none.

final class WorkflowFlowGraphProvider
    extends $FunctionalProvider<AsyncValue<FlowGraph?>, FlowGraph?, FutureOr<FlowGraph?>>
    with $FutureModifier<FlowGraph?>, $FutureProvider<FlowGraph?> {
  /// The graph of the active (or latest) version of workflow [workflowId], without a run (S-146) —
  /// `null` when that version has none.
  WorkflowFlowGraphProvider._({
    required WorkflowFlowGraphFamily super.from,
    required String super.argument,
  }) : super(
         retry: neverRetry,
         name: r'workflowFlowGraphProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$workflowFlowGraphHash();

  @override
  String toString() {
    return r'workflowFlowGraphProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<FlowGraph?> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<FlowGraph?> create(Ref ref) {
    final argument = this.argument as String;
    return workflowFlowGraph(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is WorkflowFlowGraphProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$workflowFlowGraphHash() => r'5538c9d3ac6b4eba31ed8fb0fa55f98da91cf0d8';

/// The graph of the active (or latest) version of workflow [workflowId], without a run (S-146) —
/// `null` when that version has none.

final class WorkflowFlowGraphFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<FlowGraph?>, String> {
  WorkflowFlowGraphFamily._()
    : super(
        retry: neverRetry,
        name: r'workflowFlowGraphProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The graph of the active (or latest) version of workflow [workflowId], without a run (S-146) —
  /// `null` when that version has none.

  WorkflowFlowGraphProvider call(String workflowId) =>
      WorkflowFlowGraphProvider._(argument: workflowId, from: this);

  @override
  String toString() => r'workflowFlowGraphProvider';
}
