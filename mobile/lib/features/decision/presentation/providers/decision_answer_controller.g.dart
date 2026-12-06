// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'decision_answer_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.

@ProviderFor(DecisionAnswerController)
final decisionAnswerControllerProvider = DecisionAnswerControllerFamily._();

/// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.
final class DecisionAnswerControllerProvider
    extends $NotifierProvider<DecisionAnswerController, DecisionAnswering> {
  /// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.
  DecisionAnswerControllerProvider._({
    required DecisionAnswerControllerFamily super.from,
    required String super.argument,
  }) : super(
         retry: null,
         name: r'decisionAnswerControllerProvider',
         isAutoDispose: false,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$decisionAnswerControllerHash();

  @override
  String toString() {
    return r'decisionAnswerControllerProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  DecisionAnswerController create() => DecisionAnswerController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DecisionAnswering value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DecisionAnswering>(value),
    );
  }

  @override
  bool operator ==(Object other) {
    return other is DecisionAnswerControllerProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$decisionAnswerControllerHash() => r'987992f84731cbf8ffa310d84352a99fb2032408';

/// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.

final class DecisionAnswerControllerFamily extends $Family
    with
        $ClassFamilyOverride<
          DecisionAnswerController,
          DecisionAnswering,
          DecisionAnswering,
          DecisionAnswering,
          String
        > {
  DecisionAnswerControllerFamily._()
    : super(
        retry: null,
        name: r'decisionAnswerControllerProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: false,
      );

  /// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.

  DecisionAnswerControllerProvider call(String decisionId) =>
      DecisionAnswerControllerProvider._(argument: decisionId, from: this);

  @override
  String toString() => r'decisionAnswerControllerProvider';
}

/// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.

abstract class _$DecisionAnswerController extends $Notifier<DecisionAnswering> {
  late final _$args = ref.$arg as String;
  String get decisionId => _$args;

  DecisionAnswering build(String decisionId);
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<DecisionAnswering, DecisionAnswering>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<DecisionAnswering, DecisionAnswering>,
              DecisionAnswering,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, () => build(_$args));
  }
}
