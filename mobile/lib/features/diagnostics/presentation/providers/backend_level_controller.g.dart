// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'backend_level_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning

@ProviderFor(BackendLevelController)
final backendLevelControllerProvider = BackendLevelControllerProvider._();

final class BackendLevelControllerProvider
    extends $AsyncNotifierProvider<BackendLevelController, BackendLevel> {
  BackendLevelControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: _neverRetry,
        name: r'backendLevelControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$backendLevelControllerHash();

  @$internal
  @override
  BackendLevelController create() => BackendLevelController();
}

String _$backendLevelControllerHash() => r'8a3a2dae578582f08b47a9cc2de1149f312206b9';

abstract class _$BackendLevelController extends $AsyncNotifier<BackendLevel> {
  FutureOr<BackendLevel> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<BackendLevel>, BackendLevel>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<BackendLevel>, BackendLevel>,
              AsyncValue<BackendLevel>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
