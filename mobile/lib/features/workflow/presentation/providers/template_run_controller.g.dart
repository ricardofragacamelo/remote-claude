// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'template_run_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The models of the product.

@ProviderFor(workflowTemplates)
final workflowTemplatesProvider = WorkflowTemplatesProvider._();

/// The models of the product.

final class WorkflowTemplatesProvider
    extends
        $FunctionalProvider<
          AsyncValue<List<WorkflowTemplate>>,
          List<WorkflowTemplate>,
          FutureOr<List<WorkflowTemplate>>
        >
    with $FutureModifier<List<WorkflowTemplate>>, $FutureProvider<List<WorkflowTemplate>> {
  /// The models of the product.
  WorkflowTemplatesProvider._()
    : super(
        from: null,
        argument: null,
        retry: neverRetry,
        name: r'workflowTemplatesProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$workflowTemplatesHash();

  @$internal
  @override
  $FutureProviderElement<List<WorkflowTemplate>> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<List<WorkflowTemplate>> create(Ref ref) {
    return workflowTemplates(ref);
  }
}

String _$workflowTemplatesHash() => r'df2435557742bef0e85e4627413ca489b5d2ee2a';

/// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
/// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
/// changed since takes a new one (S-201).

@ProviderFor(TemplateRunController)
final templateRunControllerProvider = TemplateRunControllerFamily._();

/// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
/// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
/// changed since takes a new one (S-201).
final class TemplateRunControllerProvider
    extends $NotifierProvider<TemplateRunController, RunStarting> {
  /// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
  /// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
  /// changed since takes a new one (S-201).
  TemplateRunControllerProvider._({
    required TemplateRunControllerFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'templateRunControllerProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$templateRunControllerHash();

  @override
  String toString() {
    return r'templateRunControllerProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  TemplateRunController create() => TemplateRunController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RunStarting value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RunStarting>(value),
    );
  }

  @override
  bool operator ==(Object other) {
    return other is TemplateRunControllerProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$templateRunControllerHash() => r'5cc1c7cf6c51f9dee4857db8b508f098f36f2b93';

/// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
/// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
/// changed since takes a new one (S-201).

final class TemplateRunControllerFamily extends $Family
    with
        $ClassFamilyOverride<TemplateRunController, RunStarting, RunStarting, RunStarting, String> {
  TemplateRunControllerFamily._()
    : super(
        retry: null,
        name: r'templateRunControllerProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
  /// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
  /// changed since takes a new one (S-201).

  TemplateRunControllerProvider call(String templateId) =>
      TemplateRunControllerProvider._(argument: templateId, from: this);

  @override
  String toString() => r'templateRunControllerProvider';
}

/// Starting a run of model [templateId] — where it stands as a run by hand does: the same request sent again — a second tap, a retry
/// after the network fell — carries the same `Idempotency-Key`, so it answers the same run; a form
/// changed since takes a new one (S-201).

abstract class _$TemplateRunController extends $Notifier<RunStarting> {
  late final _$args = ref.$arg as String;
  String get templateId => _$args;

  RunStarting build(String templateId);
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
