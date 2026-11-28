// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'share_controller.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// One share at a time.

@ProviderFor(ShareController)
final shareControllerProvider = ShareControllerProvider._();

/// One share at a time.
final class ShareControllerProvider extends $NotifierProvider<ShareController, ShareState> {
  /// One share at a time.
  ShareControllerProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'shareControllerProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$shareControllerHash();

  @$internal
  @override
  ShareController create() => ShareController();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(ShareState value) {
    return $ProviderOverride(origin: this, providerOverride: $SyncValueProvider<ShareState>(value));
  }
}

String _$shareControllerHash() => r'cda401485ac4bda7e22b16ad07b91e1cf189d569';

/// One share at a time.

abstract class _$ShareController extends $Notifier<ShareState> {
  ShareState build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<ShareState, ShareState>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<ShareState, ShareState>,
              ShareState,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
