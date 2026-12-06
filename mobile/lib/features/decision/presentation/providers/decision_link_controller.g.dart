// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'decision_link_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The decision [decisionId], read from the server before anything is drawn — the push may have
/// sat in the tray while another screen answered it — and marked seen once, when open (D-11). Never
/// read again on its own: its error offers to.

@ProviderFor(decisionLink)
final decisionLinkProvider = DecisionLinkFamily._();

/// The decision [decisionId], read from the server before anything is drawn — the push may have
/// sat in the tray while another screen answered it — and marked seen once, when open (D-11). Never
/// read again on its own: its error offers to.

final class DecisionLinkProvider
    extends $FunctionalProvider<AsyncValue<DecisionItem>, DecisionItem, FutureOr<DecisionItem>>
    with $FutureModifier<DecisionItem>, $FutureProvider<DecisionItem> {
  /// The decision [decisionId], read from the server before anything is drawn — the push may have
  /// sat in the tray while another screen answered it — and marked seen once, when open (D-11). Never
  /// read again on its own: its error offers to.
  DecisionLinkProvider._({required DecisionLinkFamily super.from, required String super.argument})
    : super(
        retry: _neverRetry,
        name: r'decisionLinkProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$decisionLinkHash();

  @override
  String toString() {
    return r'decisionLinkProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<DecisionItem> $createElement($ProviderPointer pointer) =>
      $FutureProviderElement(pointer);

  @override
  FutureOr<DecisionItem> create(Ref ref) {
    final argument = this.argument as String;
    return decisionLink(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is DecisionLinkProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$decisionLinkHash() => r'e1fd4456bb78f36c1a891888f78131227210ff7e';

/// The decision [decisionId], read from the server before anything is drawn — the push may have
/// sat in the tray while another screen answered it — and marked seen once, when open (D-11). Never
/// read again on its own: its error offers to.

final class DecisionLinkFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<DecisionItem>, String> {
  DecisionLinkFamily._()
    : super(
        retry: _neverRetry,
        name: r'decisionLinkProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The decision [decisionId], read from the server before anything is drawn — the push may have
  /// sat in the tray while another screen answered it — and marked seen once, when open (D-11). Never
  /// read again on its own: its error offers to.

  DecisionLinkProvider call(String decisionId) =>
      DecisionLinkProvider._(argument: decisionId, from: this);

  @override
  String toString() => r'decisionLinkProvider';
}
