// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'manual_run_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The form of a run of [workflowId]: its name and the inputs of its active version.

@ProviderFor(runForm)
final runFormProvider = RunFormFamily._();

/// The form of a run of [workflowId]: its name and the inputs of its active version.

final class RunFormProvider
    extends $FunctionalProvider<AsyncValue<RunForm>, RunForm, FutureOr<RunForm>>
    with $FutureModifier<RunForm>, $FutureProvider<RunForm> {
  /// The form of a run of [workflowId]: its name and the inputs of its active version.
  RunFormProvider._({required RunFormFamily super.from, required String super.argument})
    : super(
        retry: neverRetry,
        name: r'runFormProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$runFormHash();

  @override
  String toString() {
    return r'runFormProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<RunForm> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<RunForm> create(Ref ref) {
    final argument = this.argument as String;
    return runForm(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is RunFormProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$runFormHash() => r'11fb153a1bf917c6f5d188774eff43e1df40e365';

/// The form of a run of [workflowId]: its name and the inputs of its active version.

final class RunFormFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<RunForm>, String> {
  RunFormFamily._()
    : super(
        retry: neverRetry,
        name: r'runFormProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The form of a run of [workflowId]: its name and the inputs of its active version.

  RunFormProvider call(String workflowId) => RunFormProvider._(argument: workflowId, from: this);

  @override
  String toString() => r'runFormProvider';
}

/// Starting a run of [workflowId].

@ProviderFor(ManualRunController)
final manualRunControllerProvider = ManualRunControllerFamily._();

/// Starting a run of [workflowId].
final class ManualRunControllerProvider
    extends $NotifierProvider<ManualRunController, RunStarting> {
  /// Starting a run of [workflowId].
  ManualRunControllerProvider._({
    required ManualRunControllerFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'manualRunControllerProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$manualRunControllerHash();

  @override
  String toString() {
    return r'manualRunControllerProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  ManualRunController create() => ManualRunController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RunStarting value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RunStarting>(value),
    );
  }

  @override
  bool operator ==(Object other) {
    return other is ManualRunControllerProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$manualRunControllerHash() => r'48596be678e3a5b47ff80ce8362ecd1edb654743';

/// Starting a run of [workflowId].

final class ManualRunControllerFamily extends $Family
    with $ClassFamilyOverride<ManualRunController, RunStarting, RunStarting, RunStarting, String> {
  ManualRunControllerFamily._()
    : super(
        retry: null,
        name: r'manualRunControllerProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// Starting a run of [workflowId].

  ManualRunControllerProvider call(String workflowId) =>
      ManualRunControllerProvider._(argument: workflowId, from: this);

  @override
  String toString() => r'manualRunControllerProvider';
}

/// Starting a run of [workflowId].

abstract class _$ManualRunController extends $Notifier<RunStarting> {
  late final _$args = ref.$arg as String;
  String get workflowId => _$args;

  RunStarting build(String workflowId);
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<RunStarting, RunStarting>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<RunStarting, RunStarting>,
              RunStarting,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, () => build(_$args));
  }
}
