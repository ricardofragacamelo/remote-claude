// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'decision_box_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The box, kept alive so the menu's counter and the screen read the same list.

@ProviderFor(DecisionBoxController)
final decisionBoxControllerProvider = DecisionBoxControllerProvider._();

/// The box, kept alive so the menu's counter and the screen read the same list.
final class DecisionBoxControllerProvider
    extends $AsyncNotifierProvider<DecisionBoxController, DecisionBox> {
  /// The box, kept alive so the menu's counter and the screen read the same list.
  DecisionBoxControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: _neverRetry,
        name: r'decisionBoxControllerProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$decisionBoxControllerHash();

  @$internal
  @override
  DecisionBoxController create() => DecisionBoxController();
}

String _$decisionBoxControllerHash() => r'0987d83e07d620f72d0ca5bc1dccbdb7aed58d76';

/// The box, kept alive so the menu's counter and the screen read the same list.

abstract class _$DecisionBoxController extends $AsyncNotifier<DecisionBox> {
  FutureOr<DecisionBox> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<DecisionBox>, DecisionBox>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<DecisionBox>, DecisionBox>,
              AsyncValue<DecisionBox>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
