// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'decision_providers.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The box's edge of the backend.

@ProviderFor(decisionApiDataSource)
final decisionApiDataSourceProvider = DecisionApiDataSourceProvider._();

/// The box's edge of the backend.

final class DecisionApiDataSourceProvider
    extends $FunctionalProvider<DecisionApiDataSource, DecisionApiDataSource, DecisionApiDataSource>
    with $Provider<DecisionApiDataSource> {
  /// The box's edge of the backend.
  DecisionApiDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'decisionApiDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$decisionApiDataSourceHash();

  @$internal
  @override
  $ProviderElement<DecisionApiDataSource> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DecisionApiDataSource create(Ref ref) {
    return decisionApiDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DecisionApiDataSource value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DecisionApiDataSource>(value),
    );
  }
}

String _$decisionApiDataSourceHash() => r'c46cf16a7e9388f69aeab8b5e69bb39f0d4745c9';

/// The box repository.

@ProviderFor(decisionRepository)
final decisionRepositoryProvider = DecisionRepositoryProvider._();

/// The box repository.

final class DecisionRepositoryProvider
    extends $FunctionalProvider<DecisionRepository, DecisionRepository, DecisionRepository>
    with $Provider<DecisionRepository> {
  /// The box repository.
  DecisionRepositoryProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'decisionRepositoryProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$decisionRepositoryHash();

  @$internal
  @override
  $ProviderElement<DecisionRepository> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DecisionRepository create(Ref ref) {
    return decisionRepository(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DecisionRepository value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DecisionRepository>(value),
    );
  }
}

String _$decisionRepositoryHash() => r'300e08e06491c0de0bd328d068592c40f96bded1';

/// The box's edge of the socket — one per connection, gone with it.

@ProviderFor(decisionWsDataSource)
final decisionWsDataSourceProvider = DecisionWsDataSourceProvider._();

/// The box's edge of the socket — one per connection, gone with it.

final class DecisionWsDataSourceProvider
    extends $FunctionalProvider<DecisionFeed, DecisionFeed, DecisionFeed>
    with $Provider<DecisionFeed> {
  /// The box's edge of the socket — one per connection, gone with it.
  DecisionWsDataSourceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'decisionWsDataSourceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$decisionWsDataSourceHash();

  @$internal
  @override
  $ProviderElement<DecisionFeed> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  DecisionFeed create(Ref ref) {
    return decisionWsDataSource(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(DecisionFeed value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<DecisionFeed>(value),
    );
  }
}

String _$decisionWsDataSourceHash() => r'709a2e5fc22970641774def0ff324d6eb0b10cb8';
