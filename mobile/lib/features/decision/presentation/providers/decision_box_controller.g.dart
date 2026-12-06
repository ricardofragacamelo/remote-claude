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

String _$decisionBoxControllerHash() => r'dd9f7867f37f2a7f8a3831d83885c4aa517e741d';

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

/// How many decisions wait — the counter of the menu (D-19); `0` while unknown.

@ProviderFor(decisionCount)
final decisionCountProvider = DecisionCountProvider._();

/// How many decisions wait — the counter of the menu (D-19); `0` while unknown.

final class DecisionCountProvider extends $FunctionalProvider<int, int, int> with $Provider<int> {
  /// How many decisions wait — the counter of the menu (D-19); `0` while unknown.
  DecisionCountProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'decisionCountProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$decisionCountHash();

  @$internal
  @override
  $ProviderElement<int> $createElement($ProviderPointer pointer) => $ProviderElement(pointer);

  @override
  int create(Ref ref) {
    return decisionCount(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(int value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<int>(value));
  }
}

String _$decisionCountHash() => r'19386607a141ae57149f6b7cfa3cb91fa92971bb';
